"""Reads the books straight from their tables, for the tests, never through the posting code they check."""

from dataclasses import dataclass
from datetime import date

from accountable import db
from accountable.books.tables import accounts, journal_entries, journal_lines
from sqlalchemy import select


@dataclass(frozen=True)
class Booked:
    id: int
    on: date
    kind: str
    source_type: str
    source_id: int | None
    document_type: str | None
    document_id: int | None
    reverses_id: int | None
    created_by: str | None
    lines: tuple[tuple[str, int, int], ...]
    """Each as (account code, debit cents, credit cents), in the order posted."""


def booked(source_type: str | None = None, source_id: int | None = None) -> list[Booked]:
    """Every entry in the order posted, or one record's."""
    query = select(journal_entries).order_by(journal_entries.c.id)
    if source_type is not None:
        query = query.where(journal_entries.c.source_type == source_type, journal_entries.c.source_id == source_id)
    with db.reading() as conn:
        entries = conn.execute(query).all()
        lines = conn.execute(
            select(
                journal_lines.c.entry_id,
                accounts.c.code,
                journal_lines.c.debit_cents,
                journal_lines.c.credit_cents,
            )
            .join(accounts, accounts.c.id == journal_lines.c.account_id)
            .order_by(journal_lines.c.id)
        ).all()
    by_entry: dict[int, list[tuple[str, int, int]]] = {entry.id: [] for entry in entries}
    for line in lines:
        if line.entry_id in by_entry:
            by_entry[line.entry_id].append((line.code, line.debit_cents, line.credit_cents))
    return [
        Booked(
            entry.id,
            entry.entry_date,
            entry.kind,
            entry.source_type,
            entry.source_id,
            entry.document_type,
            entry.document_id,
            entry.reverses_id,
            entry.created_by,
            tuple(by_entry[entry.id]),
        )
        for entry in entries
    ]


def balance(code: str, up_to: date | None = None) -> int:
    """An account's debits less its credits on a date, or in all."""
    total = 0
    for entry in booked():
        if up_to is None or entry.on <= up_to:
            total += sum(debit - credit for line_code, debit, credit in entry.lines if line_code == code)
    return total


def net(source_type: str, source_id: int | None, up_to: date | None = None) -> dict[str, int]:
    """What one record's entries add to each account, debits less credits."""
    found: dict[str, int] = {}
    for entry in booked(source_type, source_id):
        if up_to is None or entry.on <= up_to:
            for code, debit, credit in entry.lines:
                found[code] = found.get(code, 0) + debit - credit
    return {code: cents for code, cents in found.items() if cents}
