"""Who added and last changed a record, and when (AU8, AU9).

Writes stamp a record through `added` and `changed`. Reads give the people's names back through
`with_authors`. Renumbering the board never stamps (decision 17), so nothing stamps by itself.
"""

from datetime import datetime

from sqlalchemy import FromClause, Table
from sqlalchemy.sql.expression import ColumnElement

from backend.core import config
from backend.core.auth import User
from backend.core.users import person_name, users

AUTHOR_IDS = ("created_by", "updated_by")


def changed(user: User, at: datetime | None = None) -> dict:
    """The values that record `user` as the last to change a record, now or `at`."""
    return {"updated_at": at or config.now(), "updated_by": user.id}


def added(user: User) -> dict:
    """The values that record `user` as the one who added a record, and its last change."""
    now = config.now()
    return {"created_at": now, "created_by": user.id, **changed(user, now)}


def with_authors(
    table: Table, from_clause: FromClause
) -> tuple[list[ColumnElement], FromClause]:
    """`table`'s columns with `created_by` and `updated_by` as names, and the join they need.

    Each is the person's name, or their email without one, or null for the sample data.
    """
    creator = users.alias(f"{table.name}_creator")
    editor = users.alias(f"{table.name}_editor")
    columns: list[ColumnElement] = [
        column for column in table.c if column.name not in AUTHOR_IDS
    ]
    columns += [
        person_name(creator).label("created_by"),
        person_name(editor).label("updated_by"),
    ]
    joined = from_clause.outerjoin(
        creator, creator.c.id == table.c.created_by
    ).outerjoin(editor, editor.c.id == table.c.updated_by)
    return columns, joined
