"""The four checks that the books agree with the records (J19).

This file is written once and no later change may edit it, so a later change can't loosen the
checks. Each reads the records and the books separately, through their tables, never through
the posting code it checks. Each runs on the sample data and after every kind of change.
"""

from datetime import date, datetime, time, timedelta

import pytest
from accountable import db
from accountable.bills import sample_data as bill_samples
from accountable.bills.tables import bills
from accountable.books.tables import accounts, journal_entries, journal_lines
from accountable.company import sample_data as company_samples
from accountable.crm import sample_data
from accountable.invoices import sample_data as invoice_samples
from accountable.invoices.tables import invoices, payments
from accountable.products import sample_data as product_samples
from accountable.quotes import sample_data as quote_samples
from conftest import TODAY
from sqlalchemy import func, select


def the_four_checks() -> None:
    with db.reading() as conn:
        _every_entry_balances(conn)
        _the_books_as_a_whole_balance(conn)
        _receivable_equals_what_the_invoices_say_is_owed(conn)
        _payable_equals_the_unpaid_bills(conn)


def _every_entry_balances(conn) -> None:
    sides = conn.execute(
        select(
            journal_entries.c.id,
            func.coalesce(func.sum(journal_lines.c.debit_cents), 0).label("debits"),
            func.coalesce(func.sum(journal_lines.c.credit_cents), 0).label("credits"),
        )
        .outerjoin(journal_lines, journal_lines.c.entry_id == journal_entries.c.id)
        .group_by(journal_entries.c.id)
    ).all()
    assert [row.id for row in sides if row.debits != row.credits] == []
    assert [row.id for row in sides if row.debits == 0] == [], "an entry with no lines was posted"


def _the_books_as_a_whole_balance(conn) -> None:
    debits, credits = conn.execute(
        select(
            func.coalesce(func.sum(journal_lines.c.debit_cents), 0),
            func.coalesce(func.sum(journal_lines.c.credit_cents), 0),
        )
    ).one()
    assert debits == credits


def _balance(conn, code: str) -> int:
    """Debits less credits, which is the balance of an account whose normal side is debit."""
    return conn.execute(
        select(func.coalesce(func.sum(journal_lines.c.debit_cents - journal_lines.c.credit_cents), 0))
        .join(accounts, accounts.c.id == journal_lines.c.account_id)
        .where(accounts.c.code == code)
    ).scalar_one()


def _receivable_equals_what_the_invoices_say_is_owed(conn) -> None:
    billed = conn.execute(
        select(func.coalesce(func.sum(invoices.c.total_cents), 0)).where(invoices.c.status == "issued")
    ).scalar_one()
    paid = conn.execute(
        select(func.coalesce(func.sum(payments.c.amount_cents), 0))
        .join(invoices, invoices.c.id == payments.c.invoice_id)
        .where(invoices.c.status == "issued")
    ).scalar_one()
    assert _balance(conn, "1100") == billed - paid


def _payable_equals_the_unpaid_bills(conn) -> None:
    owed = conn.execute(
        select(func.coalesce(func.sum(bills.c.amount_cents + bills.c.tax_cents), 0)).where(bills.c.paid_on.is_(None))
    ).scalar_one()
    # Payable is a credit account.
    assert -_balance(conn, "2000") == owed


# The sample data


def seed(today: date) -> None:
    with db.writing() as conn:
        sample_data.fill(conn, today)
        product_samples.fill(conn, today)
        bill_samples.fill(conn, today)
        company_samples.fill(conn, today, datetime.combine(today, time(12)))
        quote_samples.fill(conn, today)
        invoice_samples.fill(conn, today)


@pytest.mark.parametrize("today", [date(2027, 1, 1), date(2027, 3, 15), date(2028, 2, 29)], ids=str)
def test_the_checks_hold_on_the_sample_data(database, today):
    seed(today)
    with db.reading() as conn:
        assert conn.execute(select(func.count()).select_from(journal_entries)).scalar_one() > 200
    the_four_checks()


def test_the_checks_hold_on_a_new_database(database):
    the_four_checks()


# Every kind of change in the table in books.md, through the routes


def step(api_call) -> None:
    api_call()
    the_four_checks()


def test_the_checks_hold_after_every_invoice_and_payment_event(billing):
    issued = billing.issued(billing.line("Annual support plan"), on=TODAY - timedelta(days=10))
    the_four_checks()
    second = billing.issued(billing.line("Pro license", quantity=3), on=TODAY - timedelta(days=9))
    the_four_checks()
    paid = billing.pay(issued, 150000)
    the_four_checks()
    billing.pay(second, second["total_cents"], on=TODAY - timedelta(days=5))
    the_four_checks()
    payment_id = paid["payments"][0]["id"]
    assert billing.api.delete(f"/api/invoices/{issued['id']}/payments/{payment_id}").status_code == 200
    the_four_checks()
    assert billing.api.post(f"/api/invoices/{issued['id']}/void", json={}).status_code == 200
    the_four_checks()
    draft = billing.draft()
    the_four_checks()
    assert billing.api.delete(f"/api/invoices/{draft['id']}").status_code == 204
    the_four_checks()


def test_the_checks_hold_after_every_bill_event(api, make):
    supplier = make.organization("Northwind Software")

    def add(**values) -> dict:
        body = {
            "organization_id": supplier,
            "bill_number": f"B-{values.pop('number')}",
            "bill_date": "2026-10-01",
            "amount_cents": 124000,
            "tax_cents": 11005,
            "category": "software",
            **values,
        }
        reply = api.post("/api/bills", json=body)
        assert reply.status_code == 201, reply.text
        the_four_checks()
        return reply.json()

    def change(bill: dict, **values) -> None:
        assert api.patch(f"/api/bills/{bill['id']}", json=values).status_code == 200
        the_four_checks()

    plain = add(number=1)
    paid_on_add = add(number=2, paid_on="2026-10-20", category="travel")
    zero = add(number=3, amount_cents=0, tax_cents=0)
    change(plain, paid_on="2026-10-15")
    change(plain, paid_on="2026-10-18")
    change(plain, paid_on=None)
    change(plain, paid_on="2026-10-18")
    change(plain, amount_cents=999, category="office")
    change(plain, bill_date="2026-10-03", tax_cents=1)
    change(paid_on_add, amount_cents=5, tax_cents=0)
    change(zero, amount_cents=700)
    change(zero, amount_cents=0)
    change(paid_on_add, notes="Only a note")
    for bill in (plain, paid_on_add, zero):
        assert api.delete(f"/api/bills/{bill['id']}").status_code == 204
        the_four_checks()


def test_the_checks_hold_after_every_change_to_the_opening_balance(api):
    for cents, on in [
        (4_000_000, "2026-01-01"),
        (5_000_000, "2026-01-01"),
        (5_000_000, "2026-03-01"),
        (-250000, "2026-03-01"),
        (0, "2026-03-01"),
        (None, None),
    ]:
        reply = api.patch(
            "/api/settings",
            json={"company_name": "Plainsong", "opening_balance_cents": cents, "opening_balance_on": on},
        )
        assert reply.status_code == 200
        the_four_checks()
