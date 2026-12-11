"""What the opening balance posts to the books (J13): Cash and Owner's equity, on the balance's date."""

from datetime import date, datetime

from sqlalchemy import Connection

from accountable.books import accounts
from accountable.books.posting import Entry, Line, live, post, reverse

SOURCE = "opening_balance"


def _entry(cents: int, on: date, kind: str) -> Entry:
    """A balance below zero debits Owner's equity and credits Cash, so the entry still balances."""
    lines = [Line(accounts.CASH, debit_cents=cents), Line(accounts.OWNERS_EQUITY, credit_cents=cents)]
    if cents < 0:
        lines = [Line(accounts.OWNERS_EQUITY, debit_cents=-cents), Line(accounts.CASH, credit_cents=-cents)]
    return Entry(on, kind, SOURCE, None, None, None, lines)


def sync(conn: Connection, cents: int | None, on: date | None, user: str | None, now: datetime) -> None:
    """Brings the opening balance's entry to the balance now saved: nothing if it's the same,
    the old one reversed and a new one posted if it changed, the old one reversed if it's cleared."""
    found = live(conn, SOURCE, None)
    existing = found[0] if found else None
    wanted = None if cents is None or on is None else _entry(cents, on, "")
    if (
        existing is not None
        and wanted is not None
        and (existing.on, existing.lines) == (wanted.on, tuple(wanted.lines))
    ):
        return
    if existing is not None:
        reverse(conn, existing.id, "opening_balance_changed" if wanted else "opening_balance_cleared", user, now)
    if cents is not None and on is not None:
        kind = "opening_balance_changed" if existing else "opening_balance_set"
        post(conn, _entry(cents, on, kind), user, now)
