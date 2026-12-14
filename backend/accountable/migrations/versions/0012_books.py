"""The books (J1 to J18): the chart of accounts, the journal's entries and their lines.

The twelve accounts are added here, and so are the entries for every record that exists
already, dated as each event was, so the books are complete from the first day (J15). Nothing
that exists is changed. The records are read through this migration's own table definitions,
and the entries are written without the app's posting code, so a later change to either can't
change what this did. A test checks the two agree (J16).

On Postgres, the three new tables get row-level security with no policies, like every other.

Revision ID: 0012
Revises: 0011
"""

from collections.abc import Sequence
from datetime import UTC, date, datetime
from typing import Any

import sqlalchemy as sa
from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None

NEW_TABLES = ["accounts", "journal_entries", "journal_lines"]

# Written out here, apart from books/accounts.py: code, name, type and normal side.
CHART = [
    ("1000", "Cash", "asset", "debit"),
    ("1100", "Receivable", "asset", "debit"),
    ("2000", "Payable", "liability", "credit"),
    ("2100", "Tax payable", "liability", "credit"),
    ("3000", "Owner's equity", "equity", "credit"),
    ("4000", "Revenue", "revenue", "credit"),
    ("5100", "Software", "expense", "debit"),
    ("5200", "Contractors", "expense", "debit"),
    ("5300", "Travel", "expense", "debit"),
    ("5400", "Office", "expense", "debit"),
    ("5500", "Marketing", "expense", "debit"),
    ("5900", "Other", "expense", "debit"),
]
EXPENSE = {
    "software": "5100",
    "contractors": "5200",
    "travel": "5300",
    "office": "5400",
    "marketing": "5500",
    "other": "5900",
}

_invoices = sa.table(
    "invoices",
    sa.column("id"),
    sa.column("status"),
    sa.column("issue_date", sa.Date),
    sa.column("subtotal_cents"),
    sa.column("tax_cents"),
    sa.column("total_cents"),
    sa.column("issued_by"),
    sa.column("voided_by"),
)
_payments = sa.table(
    "payments",
    sa.column("id"),
    sa.column("invoice_id"),
    sa.column("paid_on", sa.Date),
    sa.column("amount_cents"),
    sa.column("created_by"),
)
_bills = sa.table(
    "bills",
    sa.column("id"),
    sa.column("bill_date", sa.Date),
    sa.column("amount_cents"),
    sa.column("tax_cents"),
    sa.column("category"),
    sa.column("paid_on", sa.Date),
    sa.column("created_by"),
    sa.column("updated_by"),
)
_settings = sa.table(
    "company_settings",
    sa.column("opening_balance_cents"),
    sa.column("opening_balance_on", sa.Date),
    sa.column("updated_by"),
)
_accounts = sa.table(
    "accounts",
    sa.column("id", sa.Integer),
    sa.column("code", sa.Text),
    sa.column("name", sa.Text),
    sa.column("type", sa.Text),
    sa.column("normal_side", sa.Text),
    sa.column("created_at", sa.DateTime),
)
# A Table, not a lightweight one, so the ids of the rows written come back in order.
_entries = sa.Table(
    "journal_entries",
    sa.MetaData(),
    sa.Column("id", sa.Integer, primary_key=True),
    sa.Column("entry_date", sa.Date),
    sa.Column("kind", sa.Text),
    sa.Column("source_type", sa.Text),
    sa.Column("source_id", sa.Integer),
    sa.Column("document_type", sa.Text),
    sa.Column("document_id", sa.Integer),
    sa.Column("reverses_id", sa.Integer),
    sa.Column("created_by", sa.Text),
    sa.Column("created_at", sa.DateTime),
)
_lines = sa.table(
    "journal_lines",
    sa.column("entry_id"),
    sa.column("account_id"),
    sa.column("debit_cents"),
    sa.column("credit_cents"),
)

# An entry to write: its columns, and its lines as (account code, debit, credit).
Planned = tuple[dict[str, Any], list[tuple[str, int, int]]]


def upgrade() -> None:
    _create_accounts()
    _create_entries()
    _create_lines()
    if op.get_context().dialect.name == "postgresql":
        for table in NEW_TABLES:
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
    _add_the_chart()
    # Writing out the SQL for Postgres has no database to read the records from.
    if not op.get_context().as_sql:
        _post_what_exists()


def _create_accounts() -> None:
    op.create_table(
        "accounts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("type", sa.Text(), nullable=False),
        sa.Column("normal_side", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_accounts")),
        sqlite_autoincrement=True,
    )
    op.create_index("ix_accounts_code", "accounts", ["code"], unique=True)


def _create_entries() -> None:
    op.create_table(
        "journal_entries",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("entry_date", sa.Date(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("source_type", sa.Text(), nullable=False),
        sa.Column("source_id", sa.Integer(), nullable=True),
        sa.Column("document_type", sa.Text(), nullable=True),
        sa.Column("document_id", sa.Integer(), nullable=True),
        sa.Column("reverses_id", sa.Integer(), nullable=True),
        sa.Column("created_by", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["reverses_id"], ["journal_entries.id"], name=op.f("fk_journal_entries_reverses_id_journal_entries")
        ),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], name=op.f("fk_journal_entries_created_by_users")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_journal_entries")),
        sqlite_autoincrement=True,
    )
    for column in ("entry_date", "created_by"):
        op.create_index(op.f(f"ix_journal_entries_{column}"), "journal_entries", [column], unique=False)
    op.create_index("ix_journal_entries_source", "journal_entries", ["source_type", "source_id"], unique=False)
    op.create_index("ix_journal_entries_document", "journal_entries", ["document_type", "document_id"], unique=False)
    op.create_index("ix_journal_entries_reverses_id", "journal_entries", ["reverses_id"], unique=True)


def _create_lines() -> None:
    op.create_table(
        "journal_lines",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("entry_id", sa.Integer(), nullable=False),
        sa.Column("account_id", sa.Integer(), nullable=False),
        sa.Column("debit_cents", sa.BigInteger(), nullable=False),
        sa.Column("credit_cents", sa.BigInteger(), nullable=False),
        sa.CheckConstraint(
            ((sa.column("debit_cents") > 0) & (sa.column("credit_cents") == 0))
            | ((sa.column("debit_cents") == 0) & (sa.column("credit_cents") > 0)),
            name=op.f("ck_journal_lines_one_side"),
        ),
        sa.ForeignKeyConstraint(
            ["entry_id"], ["journal_entries.id"], name=op.f("fk_journal_lines_entry_id_journal_entries")
        ),
        sa.ForeignKeyConstraint(["account_id"], ["accounts.id"], name=op.f("fk_journal_lines_account_id_accounts")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_journal_lines")),
        sqlite_autoincrement=True,
    )
    for column in ("entry_id", "account_id"):
        op.create_index(op.f(f"ix_journal_lines_{column}"), "journal_lines", [column], unique=False)


def _add_the_chart() -> None:
    now = datetime.now(UTC).replace(tzinfo=None)
    op.bulk_insert(
        _accounts,
        [
            {"code": code, "name": name, "type": kind, "normal_side": side, "created_at": now}
            for code, name, kind, side in CHART
        ],
    )


def _post_what_exists() -> None:
    connection = op.get_bind()
    chart = {row.code: row.id for row in connection.execute(sa.select(_accounts.c.code, _accounts.c.id))}
    now = datetime.now(UTC).replace(tzinfo=None)
    originals = _invoice_entries(connection, now) + _payment_entries(connection, now) + _bill_entries(connection, now)
    originals += _opening_balance_entries(connection, now)
    ids = _write(connection, originals, chart)
    _write_reversals(connection, originals, ids, chart, now)


def _entry(
    kind: str, on: date, source: tuple[str, int | None], document: tuple[str | None, int | None], by: Any, now: datetime
) -> dict[str, Any]:
    return {
        "entry_date": on,
        "kind": kind,
        "source_type": source[0],
        "source_id": source[1],
        "document_type": document[0],
        "document_id": document[1],
        "reverses_id": None,
        "created_by": by,
        "created_at": now,
    }


def _invoice_entries(connection: sa.Connection, now: datetime) -> list[Planned]:
    found = connection.execute(sa.select(_invoices).where(_invoices.c.status.in_(["issued", "void"]))).all()
    return [
        (
            _entry("invoice_issued", row.issue_date, ("invoice", row.id), ("invoice", row.id), row.issued_by, now),
            [("1100", row.total_cents, 0), ("4000", 0, row.subtotal_cents), ("2100", 0, row.tax_cents)],
        )
        for row in found
    ]


def _payment_entries(connection: sa.Connection, now: datetime) -> list[Planned]:
    return [
        (
            _entry(
                "payment_recorded", row.paid_on, ("payment", row.id), ("invoice", row.invoice_id), row.created_by, now
            ),
            [("1000", row.amount_cents, 0), ("1100", 0, row.amount_cents)],
        )
        for row in connection.execute(sa.select(_payments))
    ]


def _bill_entries(connection: sa.Connection, now: datetime) -> list[Planned]:
    planned: list[Planned] = []
    for row in connection.execute(sa.select(_bills)):
        total = row.amount_cents + row.tax_cents
        source, document = ("bill", row.id), ("bill", row.id)
        planned.append(
            (
                _entry("bill_added", row.bill_date, source, document, row.created_by, now),
                [(EXPENSE[row.category], total, 0), ("2000", 0, total)],
            )
        )
        if row.paid_on is not None:
            planned.append(
                (
                    _entry("bill_paid", row.paid_on, source, document, row.updated_by, now),
                    [("2000", total, 0), ("1000", 0, total)],
                )
            )
    return planned


def _opening_balance_entries(connection: sa.Connection, now: datetime) -> list[Planned]:
    row = connection.execute(sa.select(_settings)).first()
    if row is None or row.opening_balance_on is None:
        return []
    cents = row.opening_balance_cents
    entry = _entry(
        "opening_balance_set", row.opening_balance_on, ("opening_balance", None), (None, None), row.updated_by, now
    )
    return [
        (entry, [("1000", cents, 0), ("3000", 0, cents)] if cents > 0 else [("3000", -cents, 0), ("1000", 0, -cents)])
    ]


def _write(connection: sa.Connection, planned: Sequence[Planned], chart: dict[str, int]) -> list[int]:
    """Writes the entries that have lines, and their lines, and gives the id of each, in order."""
    kept = [(entry, [line for line in lines if line[1] or line[2]]) for entry, lines in planned]
    kept = [(entry, lines) for entry, lines in kept if lines]
    if not kept:
        return []
    ids = connection.scalars(
        sa.insert(_entries).returning(_entries.c.id, sort_by_parameter_order=True), [entry for entry, _ in kept]
    ).all()
    connection.execute(
        sa.insert(_lines),
        [
            {"entry_id": entry_id, "account_id": chart[code], "debit_cents": debit, "credit_cents": credit}
            for entry_id, (_, lines) in zip(ids, kept, strict=True)
            for code, debit, credit in lines
        ],
    )
    return list(ids)


def _write_reversals(
    connection: sa.Connection, originals: Sequence[Planned], ids: Sequence[int], chart: dict[str, int], now: datetime
) -> None:
    """A void invoice's entry is reversed, by whoever voided it, dated as it was."""
    voided = {
        row.id: row.voided_by for row in connection.execute(sa.select(_invoices).where(_invoices.c.status == "void"))
    }
    written = iter(ids)
    reversals: list[Planned] = []
    for entry, lines in originals:
        if not any(line[1] or line[2] for line in lines):
            continue
        entry_id = next(written)
        if entry["kind"] == "invoice_issued" and entry["source_id"] in voided:
            reversal = {
                **entry,
                "kind": "invoice_voided",
                "reverses_id": entry_id,
                "created_by": voided[entry["source_id"]],
            }
            reversals.append((reversal, [(code, credit, debit) for code, debit, credit in lines]))
    _write(connection, reversals, chart)


def downgrade() -> None:
    # Row-level security goes with the tables.
    op.drop_table("journal_lines")
    op.drop_table("journal_entries")
    op.drop_table("accounts")
