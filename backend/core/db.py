"""The shared database pieces: one metadata for every area's tables, the engine and connections."""

from collections.abc import Iterator
from pathlib import Path
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import Connection, Engine, MetaData, create_engine, event

metadata = MetaData()


def make_engine(path: str) -> Engine:
    """An engine on the SQLite file at `path`, with foreign keys turned on for every connection."""
    engine = create_engine(f"sqlite:///{path}")

    @event.listens_for(engine, "connect")
    def _turn_on_foreign_keys(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return engine


def create_all(engine: Engine) -> None:
    """Create the database file's folder and every table that doesn't exist yet."""
    if engine.url.database:
        Path(engine.url.database).parent.mkdir(parents=True, exist_ok=True)
    metadata.create_all(engine)


def drop_all(engine: Engine) -> None:
    metadata.drop_all(engine)


def get_conn(request: Request) -> Iterator[Connection]:
    """A connection for one request: committed if the request succeeds, rolled back if it fails."""
    with request.app.state.engine.begin() as conn:
        yield conn


# Routes take the request's connection as `conn: Conn`.
Conn = Annotated[Connection, Depends(get_conn)]
