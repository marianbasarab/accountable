"""Paid invoices, GET /api/invoices/paid (V32 to V34, V39): the invoices that show as Paid, with when each was paid."""

from datetime import date, timedelta

import pytest
from accountable import cli
from accountable.company import tax
from conftest import TODAY

PAID = "/api/invoices/paid"
number = iter(range(1, 1000))


def issued(make, deal: int, total: int = 10000, on: date = date(2026, 10, 1), **values) -> int:
    order = next(number)
    row = {
        "status": "issued",
        "number": f"INV-{order:04d}",
        "issue_order": order,
        "issue_date": on,
        "due_date": on + timedelta(days=30),
        "subtotal_cents": total,
        "tax_cents": 0,
        "tax_rate": 0,
        "total_cents": total,
    }
    return make.invoice(deal, **{**row, **values})


@pytest.fixture
def deal(make) -> int:
    return make.deal(stage="won", close_date=TODAY, organization_id=make.organization())


def ids(reply) -> list[int]:
    assert reply.status_code == 200, reply.text
    return [row["id"] for row in reply.json()]


def test_an_empty_database_gives_an_empty_list(api):
    reply = api.get(PAID)
    assert reply.status_code == 200
    assert reply.json() == []


def test_only_an_issued_invoice_whose_payments_add_up_to_its_total_is_listed(api, make, deal):
    make.invoice(deal)
    draft_with_payment = make.invoice(deal)
    make.payment(draft_with_payment, 10000)
    part = issued(make, deal)
    make.payment(part, 9999)
    overdue = issued(make, deal, on=date(2026, 8, 1))
    make.payment(overdue, 5000)
    void = issued(make, deal, status="void")
    make.payment(void, 10000)
    unpaid = issued(make, deal)
    paid = issued(make, deal)
    make.payment(paid, 4000)
    make.payment(paid, 6000)
    over_paid = issued(make, deal, total=500)
    make.payment(over_paid, 700)
    assert unpaid
    assert sorted(ids(api.get(PAID))) == sorted([paid, over_paid])


def test_a_row_carries_what_the_page_needs(api, make):
    organization = make.organization("Harbor & Pine")
    deal = make.deal("Annual support", stage="won", close_date=TODAY, organization_id=organization)
    invoice = issued(make, deal, 12345, on=date(2026, 9, 3), organization_id=organization, issue_order=7)
    make.payment(invoice, 12345, paid_on=date(2026, 9, 30))
    [row] = api.get(PAID).json()
    assert row == {
        "id": invoice,
        "number": row["number"],
        "issue_order": 7,
        "organization": {"id": organization, "name": "Harbor & Pine"},
        "deal": {"id": deal, "name": "Annual support"},
        "issue_date": "2026-09-03",
        "paid_on": "2026-09-30",
        "days_to_pay": 27,
        "total_cents": "12345",
    }


def test_paid_on_is_the_latest_payments_date_even_when_it_was_recorded_first(api, make, deal):
    invoice = issued(make, deal, 10000, on=date(2026, 9, 1))
    make.payment(invoice, 6000, paid_on=date(2026, 9, 20))
    make.payment(invoice, 4000, paid_on=date(2026, 9, 10))
    [row] = api.get(PAID).json()
    assert row["paid_on"] == "2026-09-20"
    assert row["days_to_pay"] == 19


@pytest.mark.parametrize(
    ("issue", "paid", "days"),
    [
        (date(2026, 10, 5), date(2026, 10, 5), 0),
        (date(2026, 10, 5), date(2026, 10, 6), 1),
        (date(2026, 1, 31), date(2026, 3, 1), 29),
        (date(2025, 12, 31), date(2026, 1, 1), 1),
        (date(2026, 2, 1), date(2026, 3, 1), 28),
    ],
)
def test_days_to_pay_counts_whole_days_from_the_issue_date(api, make, deal, issue, paid, days):
    invoice = issued(make, deal, on=issue)
    make.payment(invoice, 10000, paid_on=paid)
    assert api.get(PAID).json()[0]["days_to_pay"] == days


def test_deleting_the_clearing_payment_takes_it_off_and_recording_it_again_puts_it_back(api, make, deal):
    invoice = issued(make, deal)
    make.payment(invoice, 4000)
    clearing = make.payment(invoice, 6000)
    assert ids(api.get(PAID)) == [invoice]
    assert api.delete(f"/api/invoices/{invoice}/payments/{clearing}").status_code == 200
    assert ids(api.get(PAID)) == []
    body = {"paid_on": TODAY.isoformat(), "amount_cents": 6000, "method": "card"}
    assert api.post(f"/api/invoices/{invoice}/payments", json=body).status_code == 201
    assert ids(api.get(PAID)) == [invoice]


def test_it_lists_what_the_invoices_paid_filter_lists_on_the_sample_data(api, database):
    assert cli.main(["seed", "--yes"]) == 0
    listed = api.get("/api/invoices").json()
    paid = [invoice["id"] for invoice in listed if invoice["shows_as"] == "paid"]
    assert paid
    assert sorted(ids(api.get(PAID))) == sorted(paid)


def test_it_lists_what_the_filter_lists_with_every_status(api, make, deal):
    make.invoice(deal)
    issued(make, deal)
    part = issued(make, deal)
    make.payment(part, 1)
    late = issued(make, deal, on=date(2026, 1, 1))
    make.payment(late, 1)
    void = issued(make, deal, status="void")
    make.payment(void, 10000)
    for _ in range(3):
        cleared = issued(make, deal)
        make.payment(cleared, 10000)
    listed = api.get("/api/invoices").json()
    assert {invoice["shows_as"] for invoice in listed} == {"draft", "issued", "part_paid", "overdue", "paid", "void"}
    paid = [invoice["id"] for invoice in listed if invoice["shows_as"] == "paid"]
    assert len(paid) == 3
    assert sorted(ids(api.get(PAID))) == sorted(paid)


def test_totals_past_what_a_browser_number_holds_arrive_as_exact_digits(api, make, deal):
    invoice = issued(make, deal, tax.MAX_TOTAL_CENTS)
    make.payment(invoice, tax.MAX_TOTAL_CENTS)
    assert api.get(PAID).json()[0]["total_cents"] == str(tax.MAX_TOTAL_CENTS)


def test_paid_is_reached_as_itself_and_not_as_an_invoices_id(api, local_app):
    paths = list(local_app.openapi()["paths"])
    assert paths.index("/api/invoices/paid") < paths.index("/api/invoices/{invoice_id}")
    assert api.get(PAID).status_code == 200
