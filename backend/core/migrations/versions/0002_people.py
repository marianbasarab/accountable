"""People: the users table, who added and last changed each record, and row-level security.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-10
"""

from typing import Literal

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

RECORD_TABLES = ("organizations", "contacts", "deals", "activities")
AUTHOR_COLUMNS = ("created_by", "updated_by")


def _recreate() -> Literal["always", "auto"]:
    # SQLite can only add a column with a foreign key by copying the table; Postgres alters it.
    return "always" if op.get_bind().dialect.name == "sqlite" else "auto"


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("email", sa.Text, nullable=False),
        sa.Column("name", sa.Text),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )
    for table in RECORD_TABLES:
        with op.batch_alter_table(table, recreate=_recreate()) as batch:
            for column in AUTHOR_COLUMNS:
                batch.add_column(sa.Column(column, sa.Text))
                batch.create_foreign_key(
                    f"fk_{table}_{column}_users", "users", [column], ["id"]
                )
                batch.create_index(f"ix_{table}_{column}", [column])

    # Supabase's data API can reach any table in the public schema with the publishable key.
    # Row-level security with no policies closes it; the backend connects as the owner.
    if op.get_bind().dialect.name == "postgresql":
        for table in ("users", *RECORD_TABLES, "alembic_version"):
            op.execute(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY')


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        for table in ("users", *RECORD_TABLES, "alembic_version"):
            op.execute(f'ALTER TABLE "{table}" DISABLE ROW LEVEL SECURITY')
    for table in RECORD_TABLES:
        with op.batch_alter_table(table, recreate=_recreate()) as batch:
            for column in AUTHOR_COLUMNS:
                batch.drop_index(f"ix_{table}_{column}")
                batch.drop_constraint(f"fk_{table}_{column}_users", type_="foreignkey")
                batch.drop_column(column)
    op.drop_table("users")
