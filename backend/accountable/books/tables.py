"""The books' tables: the chart of accounts, the journal's entries and their lines (J1 to J6)."""

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Table,
    Text,
    column,
)

from accountable.db import TABLE_OPTIONS, metadata, utc_now
from accountable.users import users

# The twelve rows are added by the migration that makes the table, and nothing else changes them (J2).
accounts = Table(
    "accounts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("code", Text, nullable=False),
    Column("name", Text, nullable=False),
    Column("type", Text, nullable=False),
    Column("normal_side", Text, nullable=False),
    Column("created_at", DateTime, nullable=False, default=utc_now),
    Index("ix_accounts_code", "code", unique=True),
    **TABLE_OPTIONS,
)

# Never edited, and deleted only by the commands that clear the data (J4, J18). The source and
# document aren't foreign keys, because an entry outlives a deleted payment or bill.
journal_entries = Table(
    "journal_entries",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("entry_date", Date, nullable=False, index=True),
    Column("kind", Text, nullable=False),
    Column("source_type", Text, nullable=False),
    Column("source_id", Integer),
    Column("document_type", Text),
    Column("document_id", Integer),
    # The entry this one cancels. Unique, so an entry is reversed at most once (J4).
    Column("reverses_id", ForeignKey("journal_entries.id")),
    Column("created_by", ForeignKey(users.c.id), index=True),
    Column("created_at", DateTime, nullable=False, default=utc_now),
    Index("ix_journal_entries_source", "source_type", "source_id"),
    Index("ix_journal_entries_document", "document_type", "document_id"),
    Index("ix_journal_entries_reverses_id", "reverses_id", unique=True),
    **TABLE_OPTIONS,
)

# Posted with its entry, so it has no created_at. One side is more than 0 and the other is 0.
journal_lines = Table(
    "journal_lines",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("entry_id", ForeignKey(journal_entries.c.id), nullable=False, index=True),
    Column("account_id", ForeignKey(accounts.c.id), nullable=False, index=True),
    Column("debit_cents", BigInteger, nullable=False),
    Column("credit_cents", BigInteger, nullable=False),
    CheckConstraint(
        ((column("debit_cents") > 0) & (column("credit_cents") == 0))
        | ((column("debit_cents") == 0) & (column("credit_cents") > 0)),
        name="one_side",
    ),
    **TABLE_OPTIONS,
)
