"""Runs the numbered migrations in `core/migrations/versions/` on a database, with Alembic."""

from collections.abc import Generator
from contextlib import contextmanager
from functools import cache
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import Connection, Engine, MetaData, inspect

MIGRATIONS = Path(__file__).resolve().parent / "migrations"
BASELINE = "0001"


@cache
def _scripts() -> ScriptDirectory:
    return ScriptDirectory(str(MIGRATIONS))


def _config(conn: Connection) -> Config:
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS))
    config.attributes["connection"] = conn
    return config


@contextmanager
def _foreign_keys_off(engine: Engine) -> Generator[Connection]:
    """A connection with SQLite's foreign keys off, so copying a table can't cascade deletes."""
    with engine.connect() as conn:
        sqlite = conn.dialect.name == "sqlite"
        if sqlite:
            conn.exec_driver_sql("PRAGMA foreign_keys=OFF")
            conn.commit()
        try:
            yield conn
        finally:
            if sqlite:
                conn.rollback()
                conn.exec_driver_sql("PRAGMA foreign_keys=ON")
                conn.commit()


def _made_before_migrations(conn: Connection) -> bool:
    """True for a database made by `create_all` before migrations: tables but no version."""
    tables = set(inspect(conn).get_table_names())
    return "organizations" in tables and "alembic_version" not in tables


def migrate(engine: Engine) -> None:
    """Run every migration the database hasn't had yet, keeping its data.

    A database made the old way already has the baseline's tables, so it's stamped at the
    baseline first and only the later migrations run on it.
    """
    if engine.url.database and engine.dialect.name == "sqlite":
        Path(engine.url.database).parent.mkdir(parents=True, exist_ok=True)
    with _foreign_keys_off(engine) as conn:
        current = MigrationContext.configure(conn).get_current_heads()
        if set(current) == set(_scripts().get_heads()):
            return
        if _made_before_migrations(conn):
            command.stamp(_config(conn), BASELINE)
        command.upgrade(_config(conn), "head")
        conn.commit()


def reset_schema(engine: Engine) -> None:
    """Drop every table, `alembic_version` included, and migrate again to an empty database."""
    existing = MetaData()
    existing.reflect(engine)
    existing.drop_all(engine)
    migrate(engine)
