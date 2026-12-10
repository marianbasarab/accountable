from collections import Counter
from datetime import timedelta
from types import SimpleNamespace
from typing import cast

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Connection, func, insert, or_, select
from sqlalchemy.dialects import postgresql

from backend.crm import rules, seed
from backend.crm.seed import RECORD_TABLES, build, load, move_id_counters, reset
from backend.crm.tables import activities, contacts, deals, organizations
from backend.main import create_app
from backend.tests.conftest import PAT, TODAY, signed_in_headers

DATA = build(TODAY)


def user_activities(data):
    return [a for a in data["activities"] if a["type"] != "system"]


def test_record_counts():
    assert len(DATA["organizations"]) == 20
    assert len(DATA["contacts"]) == 60
    assert len(DATA["deals"]) == 50
    assert len(user_activities(DATA)) == 150


def test_organizations_span_at_least_six_industries_on_example_domains():
    assert len({o["industry"] for o in DATA["organizations"]}) >= 6
    assert all(o["website"].endswith(".example") for o in DATA["organizations"])


def test_every_status_present_in_the_spread():
    statuses = Counter(c["status"] for c in DATA["contacts"])
    assert statuses == {"lead": 25, "qualified": 15, "customer": 20}
    assert sum(1 for c in DATA["contacts"] if c["organization_id"] is None) == 6


def test_every_stage_present_in_the_spread():
    stages = Counter(d["stage"] for d in DATA["deals"])
    assert stages == {
        "new": 7,
        "qualified": 7,
        "proposal": 6,
        "negotiation": 5,
        "won": 17,
        "lost": 8,
    }
    assert all(
        isinstance(d["value"], int) and 2_000 <= d["value"] <= 120_000
        for d in DATA["deals"]
    )
    assert all(
        d["probability"] == rules.USUAL_PROBABILITY[d["stage"]] for d in DATA["deals"]
    )


def test_every_one_of_the_last_12_months_has_a_won_deal():
    won_months = {
        (d["close_date"].year, d["close_date"].month)
        for d in DATA["deals"]
        if d["stage"] == "won"
    }
    expected = set()
    year, month = TODAY.year, TODAY.month
    for _ in range(12):
        expected.add((year, month))
        year, month = (year, month - 1) if month > 1 else (year - 1, 12)
    assert expected <= won_months
    assert all(
        d["close_date"] <= TODAY for d in DATA["deals"] if d["stage"] in ("won", "lost")
    )


def test_late_deals_and_the_rest_close_in_the_next_three_months():
    open_deals = [d for d in DATA["deals"] if rules.is_open(d["stage"])]
    late = [d for d in open_deals if rules.is_late(d["stage"], d["close_date"], TODAY)]
    assert len(late) >= 4
    for deal in open_deals:
        if deal not in late:
            assert TODAY <= deal["close_date"] <= TODAY + timedelta(days=92)


def test_board_positions_are_numbered_from_zero_in_each_stage():
    for stage in rules.STAGES:
        positions = sorted(d["position"] for d in DATA["deals"] if d["stage"] == stage)
        assert positions == list(range(len(positions)))


def test_follow_ups_overdue_and_due_soon():
    rows = [a for a in DATA["activities"] if a["follow_up_date"]]
    overdue = [
        a
        for a in rows
        if rules.is_overdue(a["follow_up_date"], a["follow_up_done"], TODAY)
    ]
    soon = [
        a
        for a in rows
        if rules.is_due_soon(a["follow_up_date"], a["follow_up_done"], TODAY)
    ]
    assert 4 <= len(overdue) <= 7
    assert 5 <= len(soon) <= 8
    assert any(a["follow_up_done"] for a in rows)
    assert all(a["type"] != "system" for a in rows)


def test_every_won_deals_main_contact_is_a_customer():
    status = {c["id"]: c["status"] for c in DATA["contacts"]}
    org_of = {c["id"]: c["organization_id"] for c in DATA["contacts"]}
    for deal in DATA["deals"]:
        if deal["contact_id"] is not None:
            assert org_of[deal["contact_id"]] == deal["organization_id"]
        if deal["stage"] == "won":
            assert deal["contact_id"] is not None
            assert status[deal["contact_id"]] == "customer"


def test_stage_entries_match_each_deals_stage():
    for deal in DATA["deals"]:
        system = [
            a
            for a in DATA["activities"]
            if a["deal_id"] == deal["id"] and a["type"] == "system"
        ]
        last = max(system, key=lambda a: a["occurred_at"])["description"]
        label = rules.STAGE_LABELS[deal["stage"]]
        assert last in (f"Deal created at {label}",) or last.endswith(f" to {label}")


def test_activities_are_in_the_past_year_and_on_exactly_one_record():
    for row in DATA["activities"]:
        assert (row["contact_id"] is None) != (row["deal_id"] is None)
        assert row["occurred_at"].date() <= TODAY
    assert min(
        a["occurred_at"] for a in user_activities(DATA)
    ).date() >= TODAY - timedelta(days=366)


def test_the_same_data_twice_for_the_same_day():
    assert build(TODAY) == build(TODAY)


def test_load_writes_every_row(bare_engine):
    with bare_engine.begin() as conn:
        load(conn)
        counts = [
            conn.execute(select(func.count()).select_from(t)).scalar_one()
            for t in (organizations, contacts, deals)
        ]
        assert counts == [20, 60, 50]


def count(engine, table):
    with engine.connect() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


def test_the_sample_data_has_no_authors(bare_engine):
    """AU8: no one added the sample data."""
    with bare_engine.begin() as conn:
        load(conn)
        for table in RECORD_TABLES:
            authored = select(func.count()).where(
                or_(table.c.created_by.is_not(None), table.c.updated_by.is_not(None))
            )
            assert conn.execute(authored).scalar_one() == 0


def test_loads_on_start_into_an_empty_database(db_url):
    app = create_app(db_url)
    with TestClient(app):
        assert count(app.state.engine, organizations) == 20


def test_does_not_load_into_a_database_that_has_data(db_url):
    """G2: what one app instance writes, a new one on the same file reads back."""
    signed_in = signed_in_headers(PAT)
    with TestClient(create_app(db_url), headers=signed_in) as first:
        created = first.post(
            "/api/organizations", json={"name": "Written before the restart"}
        ).json()
        first.patch(
            "/api/contacts/1", json={"status": "customer", "job_title": "Edited"}
        )
    with TestClient(create_app(db_url), headers=signed_in) as second:
        names = [o["name"] for o in second.get("/api/organizations").json()]
        assert len(names) == 21
        assert "Written before the restart" in names
        assert second.get(f"/api/organizations/{created['id']}").status_code == 200
        assert second.get("/api/contacts/1").json()["job_title"] == "Edited"


def test_reset_brings_back_the_sample_data(bare_engine):
    with bare_engine.begin() as conn:
        load(conn)
        conn.execute(insert(organizations).values(name="Extra"))
    reset(bare_engine)
    assert count(bare_engine, organizations) == 20
    assert count(bare_engine, activities) == len(DATA["activities"])


# The id counters on Postgres (Risk 3)


class RecordingConnection:
    """Stands in for a connection to a database of the given kind, keeping what it's sent."""

    def __init__(self, dialect: str):
        self.dialect = SimpleNamespace(name=dialect)
        self.sent: list[str] = []

    def execute(self, statement, *_args):
        self.sent.append(str(statement.compile(dialect=postgresql.dialect())))


def test_id_counters_move_past_the_sample_data_on_postgres():
    conn = RecordingConnection("postgresql")
    move_id_counters(cast(Connection, conn))
    assert len(conn.sent) == len(RECORD_TABLES)
    for table, sql in zip(RECORD_TABLES, conn.sent):
        assert "setval(pg_get_serial_sequence" in sql
        assert f"max({table.name}.id)" in sql


def test_id_counters_are_left_alone_on_sqlite():
    conn = RecordingConnection("sqlite")
    move_id_counters(cast(Connection, conn))
    assert conn.sent == []


# npm run seed (decision 19)

SUPABASE = {
    "DATABASE_URL": "postgresql://owner@db.example/postgres",
    "SUPABASE_URL": "https://project.example",
    "SUPABASE_PUBLISHABLE_KEY": "publishable",
}


class StandInEngine:
    def __init__(self, url: str):
        self.url = url

    def dispose(self) -> None:
        pass


@pytest.fixture
def resets(monkeypatch):
    """The databases `npm run seed` resets, with the engine and the reset replaced."""
    reset_urls: list[str] = []
    monkeypatch.setattr(seed, "make_engine", StandInEngine)
    monkeypatch.setattr(seed, "reset", lambda engine: reset_urls.append(engine.url))
    return reset_urls


def test_seed_resets_the_local_file(resets, monkeypatch, tmp_path):
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "local.db"))
    seed.main([])
    assert resets == [f"sqlite:///{tmp_path / 'local.db'}"]


def test_seed_refuses_supabase_unless_asked_by_name(resets, monkeypatch):
    for name, value in SUPABASE.items():
        monkeypatch.setenv(name, value)
    with pytest.raises(SystemExit, match="npm run seed -- --supabase"):
        seed.main([])
    assert resets == []


def test_seed_resets_supabase_when_asked_by_name(resets, monkeypatch):
    for name, value in SUPABASE.items():
        monkeypatch.setenv(name, value)
    seed.main(["--supabase"])
    assert resets == ["postgresql+psycopg://owner@db.example/postgres"]


def test_seed_stops_with_the_settings_error_when_some_are_missing(resets, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", SUPABASE["DATABASE_URL"])
    with pytest.raises(SystemExit, match="Missing SUPABASE_URL"):
        seed.main(["--supabase"])
    assert resets == []
