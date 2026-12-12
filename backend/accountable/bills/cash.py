"""The bills' money for the cash flow: the bills marked paid, at their totals with tax, by the day
they were paid (Y2), each unpaid bill's total, expected on its due date (Y7), and the amounts before
tax by bill date, for profit (Y23). Each comes from one query, however many bills there are (Q1)."""

from datetime import date

from sqlalchemy import Connection, Row, func, select

from accountable.bills.tables import bills
from accountable.cash import Cash, Day, Item
from accountable.crm.tables import organizations

_total = bills.c.amount_cents + bills.c.tax_cents


def _moved(conn: Connection, since: date) -> list[Day]:
    rows = conn.execute(
        select(bills.c.paid_on, func.sum(_total), func.count())
        .where(bills.c.paid_on >= since)
        .group_by(bills.c.paid_on)
    ).all()
    return [Day(on=paid_on, cents=int(cents), count=count) for paid_on, cents, count in rows]


def _expected(conn: Connection, _settings: Row) -> list[Item]:
    rows = conn.execute(
        select(bills.c.id, bills.c.bill_number, organizations.c.name, bills.c.due_date, _total.label("total_cents"))
        .join(organizations, organizations.c.id == bills.c.organization_id)
        .where(bills.c.paid_on.is_(None))
    ).all()
    return [
        Item(
            id=row.id,
            name=row.bill_number,
            organization=row.name,
            due_on=row.due_date,
            pays_on=row.due_date,
            cents=int(row.total_cents),
        )
        for row in rows
    ]


def _dated(conn: Connection, first: date, last: date) -> list[Day]:
    """The bills' amounts before tax, by bill date, paid or not (Y23)."""
    rows = conn.execute(
        select(bills.c.bill_date, func.sum(bills.c.amount_cents), func.count())
        .where(bills.c.bill_date.between(first, last))
        .group_by(bills.c.bill_date)
    ).all()
    return [Day(on=billed_on, cents=int(cents), count=count) for billed_on, cents, count in rows]


CASH = Cash(flow="out", moved=_moved, expected=_expected, dated=_dated)
