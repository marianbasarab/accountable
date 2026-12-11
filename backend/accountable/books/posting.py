"""Posting to the books (J3 to J6): entries built from plain values, checked, and written.

Every area that moves money calls this from inside its own save, in the save's transaction,
so an entry and its change commit or roll back together (J5). It takes codes and cents and
never another area's tables, so the books never learn what an invoice is.
"""

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import date, datetime

from sqlalchemy import Connection, insert, select

from accountable.books.tables import accounts, journal_entries, journal_lines


@dataclass(frozen=True)
class Line:
    account: str
    """The account's code, from books/accounts.py."""
    debit_cents: int = 0
    credit_cents: int = 0


@dataclass(frozen=True)
class Entry:
    on: date
    kind: str
    source_type: str
    source_id: int | None
    document_type: str | None
    document_id: int | None
    lines: Sequence[Line]


@dataclass(frozen=True)
class Posted:
    """A live entry as it was posted, for an area to compare with what it would post now."""

    id: int
    kind: str
    on: date
    lines: tuple[Line, ...]

    def touches(self, code: str) -> bool:
        return any(line.account == code for line in self.lines)


def _kept(entry: Entry) -> list[Line]:
    """The lines of more than $0, which must balance. A line below $0 is a bug, never an entry."""
    for line in entry.lines:
        if line.debit_cents < 0 or line.credit_cents < 0 or (line.debit_cents and line.credit_cents):
            raise ValueError(f"A line takes one side, in cents above zero: {line}")
    kept = [line for line in entry.lines if line.debit_cents or line.credit_cents]
    if sum(line.debit_cents for line in kept) != sum(line.credit_cents for line in kept):
        raise ValueError(f"The entry doesn't balance: {entry}")
    return kept


def _account_ids(conn: Connection) -> dict[str, int]:
    return {row.code: row.id for row in conn.execute(select(accounts.c.code, accounts.c.id))}


def _entry_row(entry: Entry, user: str | None, now: datetime) -> dict:
    return {
        "entry_date": entry.on,
        "kind": entry.kind,
        "source_type": entry.source_type,
        "source_id": entry.source_id,
        "document_type": entry.document_type,
        "document_id": entry.document_id,
        "created_by": user,
        "created_at": now,
    }


def _line_rows(entry_id: int, lines: Sequence[Line], ids: dict[str, int]) -> list[dict]:
    return [
        {
            "entry_id": entry_id,
            "account_id": ids[line.account],
            "debit_cents": line.debit_cents,
            "credit_cents": line.credit_cents,
        }
        for line in lines
    ]


def post(conn: Connection, entry: Entry, user: str | None, now: datetime) -> int | None:
    """Writes the entry and its lines, and returns its id, or None for an entry with no line above $0."""
    kept = _kept(entry)
    if not kept:
        return None
    entry_id = conn.execute(
        insert(journal_entries).values(**_entry_row(entry, user, now)).returning(journal_entries.c.id)
    ).scalar_one()
    conn.execute(insert(journal_lines), _line_rows(entry_id, kept, _account_ids(conn)))
    return entry_id


def post_many(
    conn: Connection, entries: Sequence[Entry], user_for: Callable[[Entry], str | None], now: datetime
) -> list[int | None]:
    """The same as post() for each, in two inserts. The ids come back in order, None where nothing was posted."""
    kept = [_kept(entry) for entry in entries]
    writing = [(entry, lines) for entry, lines in zip(entries, kept, strict=True) if lines]
    if not writing:
        return [None] * len(entries)
    ids = iter(
        conn.scalars(
            insert(journal_entries).returning(journal_entries.c.id, sort_by_parameter_order=True),
            [_entry_row(entry, user_for(entry), now) for entry, _ in writing],
        ).all()
    )
    chart = _account_ids(conn)
    posted = [next(ids) if lines else None for lines in kept]
    conn.execute(
        insert(journal_lines),
        [
            row
            for entry_id, lines in zip(posted, kept, strict=True)
            if entry_id is not None
            for row in _line_rows(entry_id, lines, chart)
        ],
    )
    return posted


def live(conn: Connection, source_type: str, source_id: int | None) -> list[Posted]:
    """A record's entries that haven't been reversed and aren't reversals, oldest first."""
    entries = conn.execute(
        select(journal_entries.c.id, journal_entries.c.kind, journal_entries.c.entry_date)
        .where(
            journal_entries.c.source_type == source_type,
            journal_entries.c.source_id == source_id,
            journal_entries.c.reverses_id.is_(None),
            ~journal_entries.c.id.in_(
                select(journal_entries.c.reverses_id).where(
                    journal_entries.c.source_type == source_type,
                    journal_entries.c.source_id == source_id,
                    journal_entries.c.reverses_id.is_not(None),
                )
            ),
        )
        .order_by(journal_entries.c.id)
    ).all()
    lines = _lines_of(conn, [entry.id for entry in entries])
    return [Posted(entry.id, entry.kind, entry.entry_date, tuple(lines[entry.id])) for entry in entries]


def _lines_of(conn: Connection, entry_ids: Sequence[int]) -> dict[int, list[Line]]:
    found: dict[int, list[Line]] = {entry_id: [] for entry_id in entry_ids}
    if not entry_ids:
        return found
    rows = conn.execute(
        select(journal_lines.c.entry_id, accounts.c.code, journal_lines.c.debit_cents, journal_lines.c.credit_cents)
        .join(accounts, accounts.c.id == journal_lines.c.account_id)
        .where(journal_lines.c.entry_id.in_(entry_ids))
        .order_by(journal_lines.c.id)
    )
    for row in rows:
        found[row.entry_id].append(Line(row.code, row.debit_cents, row.credit_cents))
    return found


def reverse(conn: Connection, entry_id: int, kind: str, user: str | None, now: datetime) -> int:
    """Cancels an entry with the same lines on the opposite sides, dated as it was (J4).

    An entry already reversed is a bug in the caller, which no route can reach, so it's a
    ValueError, never a quiet double reversal.
    """
    original = conn.execute(select(journal_entries).where(journal_entries.c.id == entry_id)).one()
    if conn.scalar(select(journal_entries.c.id).where(journal_entries.c.reverses_id == entry_id)) is not None:
        raise ValueError(f"Entry {entry_id} was already reversed")
    swapped = [
        Line(line.account, line.credit_cents, line.debit_cents) for line in _lines_of(conn, [entry_id])[entry_id]
    ]
    values = {
        **_entry_row(
            Entry(
                original.entry_date,
                kind,
                original.source_type,
                original.source_id,
                original.document_type,
                original.document_id,
                swapped,
            ),
            user,
            now,
        ),
        "reverses_id": entry_id,
    }
    reversal_id = conn.execute(insert(journal_entries).values(**values).returning(journal_entries.c.id)).scalar_one()
    conn.execute(insert(journal_lines), _line_rows(reversal_id, swapped, _account_ids(conn)))
    return reversal_id
