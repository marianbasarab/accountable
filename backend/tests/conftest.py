"""Shared fixtures: a migrated database per test, a fixed today, signed-in clients, and builders."""

import os
import shutil
import socket
import time
from datetime import date, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert

from backend.core.auth import User, issue_local_token
from backend.core.db import make_engine
from backend.core.migrate import migrate
from backend.crm.tables import activities, contacts, deals, organizations
from backend.main import create_app

TODAY = date(2026, 3, 18)
PAT = User("test-pat", "pat@accountable.test", "Pat Lee")
KIM = User("test-kim", "kim@accountable.test", None)

# Settings that would point the app at Supabase, or change its mode or clock, if left in the shell.
OUTSIDE_SETTINGS = (
    "DATABASE_URL",
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "ACCOUNTABLE_DB",
    "ACCOUNTABLE_LOCAL",
    "ACCOUNTABLE_TEST",
    "ACCOUNTABLE_TIMEZONE",
    "ACCOUNTABLE_REQUIRE_SUPABASE",
)
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
TIME_LIMIT_SECONDS = 1.0


@pytest.fixture(autouse=True)
def fixed_today(monkeypatch):
    for name in OUTSIDE_SETTINGS:
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("ACCOUNTABLE_TODAY", TODAY.isoformat())


def _refuse_outside(host) -> None:
    if host not in LOCAL_HOSTS:
        raise RuntimeError(f"Tests may not reach the network ({host}).")


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    """Fail any connection, or any name lookup, outside this computer."""
    real_connect, real_connect_ex = socket.socket.connect, socket.socket.connect_ex
    real_getaddrinfo = socket.getaddrinfo

    def connect(sock, address):
        if sock.family in (socket.AF_INET, socket.AF_INET6):
            _refuse_outside(address[0])
        return real_connect(sock, address)

    def connect_ex(sock, address):
        if sock.family in (socket.AF_INET, socket.AF_INET6):
            _refuse_outside(address[0])
        return real_connect_ex(sock, address)

    def getaddrinfo(host, *args, **kwargs):
        _refuse_outside(host.decode() if isinstance(host, bytes) else host)
        return real_getaddrinfo(host, *args, **kwargs)

    monkeypatch.setattr(socket.socket, "connect", connect)
    monkeypatch.setattr(socket.socket, "connect_ex", connect_ex)
    monkeypatch.setattr(socket, "getaddrinfo", getaddrinfo)


@pytest.hookimpl(wrapper=True)
def pytest_runtest_call(item):
    """Fail a test whose call takes a second or more. Off on CI, whose machines are slower."""
    started = time.perf_counter()
    result = yield
    elapsed = time.perf_counter() - started
    if elapsed >= TIME_LIMIT_SECONDS and not os.environ.get("CI"):
        pytest.fail(
            f"{item.nodeid} took {elapsed:.2f}s; unit tests must take under a second."
        )
    return result


@pytest.fixture(scope="session")
def template_db(tmp_path_factory) -> str:
    """A migrated, empty database, built once per run and copied for each test."""
    path = str(tmp_path_factory.mktemp("template") / "template.db")
    engine = make_engine(f"sqlite:///{path}")
    migrate(engine)
    engine.dispose()
    return path


@pytest.fixture
def db_file(tmp_path, template_db):
    """A fresh, migrated database file for this test."""
    path = str(tmp_path / "test.db")
    shutil.copyfile(template_db, path)
    return path


@pytest.fixture
def db_url(db_file):
    return f"sqlite:///{db_file}"


@pytest.fixture
def app(db_url):
    return create_app(db_url, seed_on_start=False)


@pytest.fixture
def started_app(app):
    """`app` with its start-up run, until the test ends."""
    with TestClient(app):
        yield app


def signed_in_headers(user: User) -> dict[str, str]:
    token, _expires_at = issue_local_token(user)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def client(started_app):
    """A client signed in as Pat Lee."""
    return TestClient(started_app, headers=signed_in_headers(PAT))


@pytest.fixture
def other_client(started_app):
    """A client signed in as a second person, Kim, who has no name in Supabase."""
    return TestClient(started_app, headers=signed_in_headers(KIM))


@pytest.fixture
def anon_client(started_app):
    """A client that isn't signed in."""
    return TestClient(started_app)


@pytest.fixture
def engine(started_app):
    """The engine behind `app`, migrated."""
    return started_app.state.engine


@pytest.fixture
def conn(engine):
    with engine.begin() as connection:
        yield connection


@pytest.fixture
def bare_engine(db_url):
    """An engine on a migrated database, without an app."""
    engine = make_engine(db_url)
    yield engine
    engine.dispose()


# Builders: insert one record with sensible defaults and return its id.


def make_org(conn, name="Acme Corp", **fields) -> int:
    return conn.execute(
        insert(organizations).values(name=name, **fields)
    ).inserted_primary_key[0]


def make_contact(conn, name="Jane Doe", status="lead", **fields) -> int:
    values = {"name": name, "status": status, **fields}
    return conn.execute(insert(contacts).values(**values)).inserted_primary_key[0]


def make_deal(conn, organization_id, name="Acme renewal", stage="new", **fields) -> int:
    values = {
        "name": name,
        "organization_id": organization_id,
        "stage": stage,
        "value": 10_000,
        "probability": 10,
        "close_date": date(2026, 4, 30),
        "position": 0,
        **fields,
    }
    return conn.execute(insert(deals).values(**values)).inserted_primary_key[0]


def make_activity(
    conn, description="Called about pricing", type="call", **fields
) -> int:
    values = {
        "type": type,
        "description": description,
        "occurred_at": datetime(2026, 3, 10, 10, 0),
        **fields,
    }
    return conn.execute(insert(activities).values(**values)).inserted_primary_key[0]


# API helpers: create a record through the API and return its JSON.


def api_org(client, name="Acme Corp", **fields) -> dict:
    response = client.post("/api/organizations", json={"name": name, **fields})
    assert response.status_code == 201, response.text
    return response.json()


def api_contact(client, name="Jane Doe", **fields) -> dict:
    response = client.post("/api/contacts", json={"name": name, **fields})
    assert response.status_code == 201, response.text
    return response.json()


def api_deal(client, organization_id, name="Acme renewal", **fields) -> dict:
    body = {
        "name": name,
        "organization_id": organization_id,
        "value": 10_000,
        "close_date": "2026-04-30",
        **fields,
    }
    response = client.post("/api/deals", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def api_activity(
    client, on: str, record_id: int, description="Called about pricing", **fields
) -> dict:
    body = {"type": "call", "description": description, **fields}
    response = client.post(f"/api/{on}/{record_id}/activities", json=body)
    assert response.status_code == 201, response.text
    return response.json()
