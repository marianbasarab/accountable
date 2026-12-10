from datetime import date, datetime
from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from sqlalchemy import func, insert, inspect, select

from backend.core.db import make_engine, metadata
from backend.core.migrate import MIGRATIONS, migrate, reset_schema
from backend.crm.tables import contacts, deals, organizations

WHEN = datetime(2026, 1, 5, 9, 0)
NOT_SAMPLE_TABLES = {"alembic_version"}


@pytest.fixture
def empty_engine(tmp_path):
    engine = make_engine(f"sqlite:///{tmp_path / 'data' / 'new.db'}")
    yield engine
    engine.dispose()


def version(engine) -> str | None:
    with engine.connect() as conn:
        return MigrationContext.configure(conn).get_current_revision()


def differences(engine) -> list:
    with engine.connect() as conn:
        return compare_metadata(MigrationContext.configure(conn), metadata)


def make_old_style_database(engine) -> None:
    """A database as `create_all` made it before migrations: the baseline's tables, no version."""
    Path(engine.url.database or "").parent.mkdir(parents=True)
    with engine.connect() as conn:
        config = Config()
        config.set_main_option("script_location", str(MIGRATIONS))
        config.attributes["connection"] = conn
        command.upgrade(config, "0001")
        conn.exec_driver_sql("DROP TABLE alembic_version")
        conn.commit()


def add_linked_records(engine) -> None:
    stamps = {"created_at": WHEN, "updated_at": WHEN}
    with engine.begin() as conn:
        conn.execute(insert(organizations).values(id=1, name="Kept Ltd", **stamps))
        conn.execute(
            insert(contacts).values(
                id=1, name="Kept Person", status="lead", organization_id=1, **stamps
            )
        )
        conn.execute(
            insert(deals).values(
                id=1,
                name="Kept deal",
                organization_id=1,
                contact_id=1,
                stage="new",
                value=500,
                probability=10,
                close_date=date(2026, 2, 1),
                position=0,
                **stamps,
            )
        )


def test_an_empty_database_migrates_to_the_metadata(empty_engine):
    migrate(empty_engine)
    assert version(empty_engine) == "0002"
    assert differences(empty_engine) == []


def test_running_twice_changes_nothing(empty_engine):
    migrate(empty_engine)
    add_linked_records(empty_engine)
    migrate(empty_engine)
    assert version(empty_engine) == "0002"
    with empty_engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(deals)).scalar() == 1


def test_an_old_database_is_stamped_and_keeps_its_records(empty_engine):
    make_old_style_database(empty_engine)
    add_linked_records(empty_engine)
    migrate(empty_engine)
    assert version(empty_engine) == "0002"
    assert differences(empty_engine) == []
    with empty_engine.connect() as conn:
        assert conn.execute(select(contacts.c.organization_id)).all() == [(1,)]
        assert conn.execute(select(deals.c.contact_id, deals.c.created_by)).all() == [
            (1, None)
        ]
        assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1


def test_reset_schema_leaves_an_empty_migrated_database(empty_engine):
    migrate(empty_engine)
    add_linked_records(empty_engine)
    reset_schema(empty_engine)
    assert version(empty_engine) == "0002"
    with empty_engine.connect() as conn:
        assert (
            conn.execute(select(func.count()).select_from(organizations)).scalar() == 0
        )
    tables = set(inspect(empty_engine).get_table_names())
    assert tables - NOT_SAMPLE_TABLES == set(metadata.tables)


def test_the_author_columns_reference_people(empty_engine):
    migrate(empty_engine)
    for table in ("organizations", "contacts", "deals", "activities"):
        keys = inspect(empty_engine).get_foreign_keys(table)
        authors = {
            key["constrained_columns"][0]
            for key in keys
            if key["referred_table"] == "users"
        }
        assert authors == {"created_by", "updated_by"}, table
        indexed = {
            index["column_names"][0]
            for index in inspect(empty_engine).get_indexes(table)
        }
        assert {"created_by", "updated_by"} <= indexed, table
