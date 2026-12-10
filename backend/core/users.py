"""The people who sign in: Accountable's own copy of each person's id, email and name (decision 14)."""

from typing import TYPE_CHECKING

from sqlalchemy import Column, Connection, DateTime, FromClause, Table, Text, func
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.sql.expression import ColumnElement

from backend.core import config
from backend.core.db import metadata

if TYPE_CHECKING:
    from backend.core.auth import User

users = Table(
    "users",
    metadata,
    Column("id", Text, primary_key=True),
    Column("email", Text, nullable=False),
    Column("name", Text),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
)


def save_user(conn: Connection, user: "User") -> None:
    """Add the person, or bring their email and name up to date if they're already there."""
    insert = postgres_insert if conn.dialect.name == "postgresql" else sqlite_insert
    now = config.now()
    statement = insert(users).values(
        id=user.id, email=user.email, name=user.name, created_at=now, updated_at=now
    )
    conn.execute(
        statement.on_conflict_do_update(
            index_elements=[users.c.id],
            set_={"email": user.email, "name": user.name, "updated_at": now},
        )
    )


def person_name(people: FromClause) -> ColumnElement[str]:
    """A person's name as shown, from an alias of `users`: the name, or the email without one."""
    return func.coalesce(people.c.name, people.c.email)
