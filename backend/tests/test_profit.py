"""A month's profit through GET /api/cash-flow/profit (Y23 to Y26), against a few records with known
answers and today fixed on Nov 5, 2026: what was invoiced in the month less what it was billed,
both before tax, by the dates on the invoices and bills, paid or not."""

from datetime import date, timedelta
from typing import Any

import pytest
from accountable import cli, db
from accountable.bills.tables import bills
from accountable.invoices.tables import ISSUED, invoices
from sqlalchemy import event, func, select

PROFIT = "/api/cash-flow/profit"
TODAY = date(2026, 11, 5)
# $1 trillion in cents: the most a bill's amount can be.
A_TRILLION_IN_CENTS = 100_000_000_000_000


class Books:
    """A customer with a won deal to invoice, and a supplier, with records put straight in the database."""

    def __init__(self, api, make, app) -> None:
        self.api, self.make = api, make
        app.dependency_overrides[db.local_today] = lambda: TODAY
        self.customer = make.organization("Harbor & Pine")
        self.supplier = make.organization("Northwind Software")
        self.won = make.deal("Annual support", stage="won", close_date=date(2026, 1, 1), organization_id=self.customer)
        self.made = 0

    def _number(self) -> int:
        self.made += 1
        return self.made

    def invoice(self, subtotal: int, issued: date, *, tax: int = 0, status: str = ISSUED) -> int:
        number = None if status == "draft" else f"INV-{self._number():04d}"
        return self.make.invoice(
            self.won,
            status=status,
            number=number,
            organization_id=self.customer,
            issue_date=None if status == "draft" else issued,
            due_date=None if status == "draft" else issued + timedelta(days=30),
            subtotal_cents=subtotal,
            tax_cents=tax,
            total_cents=subtotal + tax,
        )

    def bill(self, amount: int, billed: date, *, tax: int = 0, paid_on: date | None = None) -> int:
        return self.make.bill(
            self.supplier,
            f"B-{self._number()}",
            bill_date=billed,
            due_date=billed + timedelta(days=30),
            amount_cents=amount,
            tax_cents=tax,
            paid_on=paid_on,
        )

    def profit(self, month: str) -> dict[str, Any]:
        reply = self.api.get(PROFIT, params={"month": month})
        assert reply.status_code == 200, reply.text
        return reply.json()


@pytest.fixture
def books(api, make, local_app) -> Books:
    return Books(api, make, local_app)


def figures(profit: dict[str, Any]) -> tuple:
    return (
        profit["invoiced_cents"],
        profit["invoice_count"],
        profit["bills_cents"],
        profit["bill_count"],
        profit["profit_cents"],
    )


def test_a_month_with_nothing_in_it_is_all_zero(books):
    assert books.profit("2026-10") == {
        "month": "2026-10",
        "label": "October 2026",
        "under_way": False,
        "invoiced_cents": "0",
        "invoice_count": 0,
        "bills_cents": "0",
        "bill_count": 0,
        "profit_cents": "0",
    }


def test_invoices_go_by_issue_date_and_bills_by_bill_date_at_the_month_boundaries(books):
    books.invoice(100_00, date(2026, 9, 30))
    books.invoice(200_00, date(2026, 10, 1))
    books.invoice(300_00, date(2026, 10, 31))
    books.invoice(400_00, date(2026, 11, 1))
    books.bill(10_00, date(2026, 9, 30))
    books.bill(20_00, date(2026, 10, 1))
    books.bill(30_00, date(2026, 10, 31))
    books.bill(40_00, date(2026, 11, 1))
    assert figures(books.profit("2026-10")) == ("50000", 2, "5000", 2, "45000")


def test_a_month_across_the_turn_of_a_year(books):
    books.invoice(500_00, date(2025, 12, 31))
    books.invoice(700_00, date(2026, 1, 1))
    books.bill(50_00, date(2026, 1, 31))
    assert figures(books.profit("2025-12")) == ("50000", 1, "0", 0, "50000")
    assert figures(books.profit("2026-01")) == ("70000", 1, "5000", 1, "65000")


def test_tax_is_left_out_on_both_sides(books):
    """A bill's tax is in its total and in spending, never in profit (Y24)."""
    books.invoice(1_000_00, date(2026, 10, 12), tax=88_75)
    books.bill(400_00, date(2026, 10, 12), tax=35_50)
    assert figures(books.profit("2026-10")) == ("100000", 1, "40000", 1, "60000")


def test_drafts_and_void_invoices_are_never_invoiced(books):
    books.invoice(100_00, date(2026, 10, 12))
    books.invoice(900_00, date(2026, 10, 12), status="draft")
    books.invoice(800_00, date(2026, 10, 12), status="void")
    assert figures(books.profit("2026-10"))[:2] == ("10000", 1)


def test_invoices_and_bills_count_whether_or_not_they_have_been_paid(books, make):
    unpaid = books.invoice(100_00, date(2026, 10, 12))
    part_paid = books.invoice(200_00, date(2026, 10, 13))
    paid = books.invoice(300_00, date(2026, 10, 14))
    make.payment(part_paid, 50_00, date(2026, 11, 1))
    make.payment(paid, 300_00, date(2026, 11, 2))
    books.bill(10_00, date(2026, 10, 12))
    books.bill(20_00, date(2026, 10, 13), paid_on=date(2026, 10, 20))
    assert unpaid
    assert figures(books.profit("2026-10")) == ("60000", 3, "3000", 2, "57000")


def test_money_paid_in_a_month_is_not_its_profit(books, make):
    """Money in and out go by when money moved. Profit goes by the dates on the records (Y23)."""
    invoice = books.invoice(100_00, date(2026, 9, 12))
    make.payment(invoice, 100_00, date(2026, 10, 2))
    books.bill(10_00, date(2026, 9, 12), paid_on=date(2026, 10, 3))
    assert figures(books.profit("2026-10")) == ("0", 0, "0", 0, "0")
    assert figures(books.profit("2026-09")) == ("10000", 1, "1000", 1, "9000")


def test_more_billed_than_invoiced_is_below_zero(books):
    books.invoice(100_00, date(2026, 10, 12))
    books.bill(425_00, date(2026, 10, 12))
    assert books.profit("2026-10")["profit_cents"] == "-32500"


def test_this_month_is_under_way_and_counts_what_is_dated_in_it_so_far(books):
    books.invoice(100_00, TODAY)
    current = books.profit("2026-11")
    assert current["under_way"] is True
    assert current["label"] == "November 2026"
    assert figures(current)[:2] == ("10000", 1)
    assert books.profit("2026-10")["under_way"] is False


def test_a_month_after_this_one_gives_what_is_already_dated_in_it(books):
    """A bill can be dated ahead, such as next month's rent entered early."""
    books.bill(1_500_00, date(2026, 12, 1))
    later = books.profit("2026-12")
    assert later["under_way"] is False
    assert figures(later) == ("0", 0, "150000", 1, "-150000")
    assert figures(books.profit("2027-01")) == ("0", 0, "0", 0, "0")


@pytest.mark.parametrize("month", ["2000-01", "2099-12"])
def test_the_first_and_last_months_are_answered(books, month):
    assert books.profit(month)["month"] == month


@pytest.mark.parametrize("month", ["1999-12", "2100-01", "2026-13", "2026-00", "2026-1", "26-11", "November", ""])
def test_anything_else_is_refused_with_the_months_message(api, month):
    reply = api.get(PROFIT, params={"month": month})
    assert (reply.status_code, reply.json()["fields"]) == (422, {"month": "Choose a month, such as 2026-12"})


def test_no_month_at_all_is_refused(api):
    assert api.get(PROFIT).status_code == 422


def test_sums_past_2_to_the_53_cents_are_sent_as_exact_digits(books):
    # Tax isn't counted, so it takes 91 of the largest bills, rather than 46, to pass 2^53.
    for _ in range(91):
        books.bill(A_TRILLION_IN_CENTS, date(2026, 10, 12))
    books.bill(1, date(2026, 10, 12))
    exact = str(91 * A_TRILLION_IN_CENTS + 1)
    assert int(exact) > 2**53
    profit = books.profit("2026-10")
    assert profit["bills_cents"] == exact
    assert profit["profit_cents"] == f"-{exact}"


def test_the_route_writes_nothing(books):
    books.invoice(100_00, date(2026, 10, 12))
    books.bill(10_00, date(2026, 10, 12))
    statements: list[str] = []

    def count(_conn, _cursor, statement, *_rest) -> None:
        statements.append(statement)

    event.listen(db.engine(), "before_cursor_execute", count)
    try:
        books.profit("2026-10")
    finally:
        event.remove(db.engine(), "before_cursor_execute", count)
    assert statements
    assert all(statement.lstrip().upper().startswith("SELECT") for statement in statements), statements


def test_the_sample_datas_month_is_its_invoices_less_its_bills_before_tax(books, monkeypatch):
    """Added up here straight from the tables, to check the route against the sample data (M3)."""
    monkeypatch.setattr(db, "local_today", lambda: TODAY)
    with db.writing() as conn:
        cli.fill_sample(conn)
    first, last = date(2026, 11, 1), date(2026, 11, 30)
    with db.reading() as conn:
        invoiced = conn.execute(
            select(func.coalesce(func.sum(invoices.c.subtotal_cents), 0)).where(
                invoices.c.status == ISSUED, invoices.c.issue_date.between(first, last)
            )
        ).scalar_one()
        billed = conn.execute(
            select(func.coalesce(func.sum(bills.c.amount_cents), 0)).where(bills.c.bill_date.between(first, last))
        ).scalar_one()
    profit = books.profit("2026-11")
    assert int(profit["bills_cents"]) > 0, "The sample data has bills dated this month (M3)"
    assert (profit["invoiced_cents"], profit["bills_cents"]) == (str(invoiced), str(billed))
    assert profit["profit_cents"] == str(invoiced - billed)
