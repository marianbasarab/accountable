"""Alembic's environment, configured in code by `backend.core.migrate` rather than an alembic.ini.

`migrate` passes the connection to run on in `config.attributes["connection"]`.
"""

from alembic import context

from backend.core.db import metadata

connection = context.config.attributes["connection"]
context.configure(
    connection=connection,
    target_metadata=metadata,
    # SQLite can't alter most of a table in place, so changes copy the table instead.
    render_as_batch=connection.dialect.name == "sqlite",
)
with context.begin_transaction():
    context.run_migrations()
