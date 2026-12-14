"""What a bill's events post to the books (J10 to J12).

A bill has at most two live entries: the bill's, which carries its total, its category and
its bill date, and while it's paid, the payment's, which carries its total and its paid date.
Adding, changing, marking paid or unpaid and deleting are all one call of sync(), with the
bill before and after, so J12 is written once.
"""

from collections.abc import Mapping
from dataclasses import replace
from datetime import datetime
from typing import Any

from sqlalchemy import Connection

from accountable.books import accounts
from accountable.books.posting import Entry, Line, Posted, live, post, reverse

Bill = Mapping[str, Any]
"""A bill's id, bill_date, amount_cents, tax_cents, category and paid_on."""


def _entry(bill: Bill, kind: str, *, paid: bool) -> Entry:
    total = bill["amount_cents"] + bill["tax_cents"]
    if paid:
        on, lines = (
            bill["paid_on"],
            [Line(accounts.PAYABLE, debit_cents=total), Line(accounts.CASH, credit_cents=total)],
        )
    else:
        on = bill["bill_date"]
        lines = [
            Line(accounts.expense_for(bill["category"]), debit_cents=total),
            Line(accounts.PAYABLE, credit_cents=total),
        ]
    return Entry(on, kind, "bill", bill["id"], "bill", bill["id"], lines)


def _wanted(bill: Bill | None, *, paid: bool) -> Entry | None:
    """The entry the bill should have in this slot, or None for none."""
    if bill is None or (paid and bill["paid_on"] is None):
        return None
    return _entry(bill, "", paid=paid)


def _carries_the_same(existing: Posted, wanted: Entry) -> bool:
    return existing.on == wanted.on and existing.lines == tuple(wanted.lines)


def _kinds(before: Bill | None, after: Bill | None, *, paid: bool) -> tuple[str, str]:
    """The kind of the reversal and of the new entry: what caused them."""
    if after is None:
        return "bill_deleted", "bill_deleted"
    if before is None:
        return "bill_added", "bill_added"
    if paid and before["paid_on"] is None:
        return "bill_changed", "bill_paid"
    if paid and after["paid_on"] is None:
        return "bill_unpaid", "bill_changed"
    return "bill_changed", "bill_changed"


def _settle(
    conn: Connection, existing: Posted | None, wanted: Entry | None, kinds: tuple[str, str], user: str, now: datetime
) -> None:
    if existing is not None and wanted is not None and _carries_the_same(existing, wanted):
        return
    if existing is not None:
        reverse(conn, existing.id, kinds[0], user, now)
    if wanted is not None:
        post(conn, replace(wanted, kind=kinds[1]), user, now)


def sync(conn: Connection, before: Bill | None, after: Bill | None, user: str, now: datetime) -> None:
    """Brings the bill's entries to what the bill now says, reversing and posting only what changed (J12)."""
    bill = after if after is not None else before
    assert bill is not None
    existing = live(conn, "bill", bill["id"])
    posted_for_payment = next((entry for entry in existing if entry.touches(accounts.CASH)), None)
    posted_for_bill = next((entry for entry in existing if not entry.touches(accounts.CASH)), None)
    _settle(conn, posted_for_bill, _wanted(after, paid=False), _kinds(before, after, paid=False), user, now)
    _settle(conn, posted_for_payment, _wanted(after, paid=True), _kinds(before, after, paid=True), user, now)


def sample_entries(bill: Bill) -> list[Entry]:
    """The entries the app would have posted for a bill added, then marked paid if it is, for the sample data (J17)."""
    entries = [_entry(bill, "bill_added", paid=False)]
    if bill["paid_on"] is not None:
        entries.append(_entry(bill, "bill_paid", paid=True))
    return entries
