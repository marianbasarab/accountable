"""The shared database pieces: one metadata for every area's tables, the engine and connections."""

from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import Connection, Engine, MetaData, create_engine, event

metadata = MetaData()


def _lower(value):
    """Python's lower(), which folds accented letters as Postgres does, unlike SQLite's (S2)."""
    return value.lower() if isinstance(value, str) else value


def make_engine(url: str) -> Engine:
    """An engine on the database at `url`.

    On SQLite, every connection turns foreign keys on and gets Postgres's `lower()`.
    """
    engine = create_engine(url, pool_pre_ping=not url.startswith("sqlite"))
    if engine.dialect.name != "sqlite":
        return engine

    @event.listens_for(engine, "connect")
    def _set_up_sqlite(dbapi_connection, _record):
        dbapi_connection.create_function("lower", 1, _lower, deterministic=True)
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return engine


def get_conn(request: Request) -> Iterator[Connection]:
    """A connection for one request: committed if the request succeeds, rolled back if it fails."""
    with request.app.state.engine.begin() as conn:
        yield conn


# Routes take the request's connection as `conn: Conn`.
Conn = Annotated[Connection, Depends(get_conn)]
