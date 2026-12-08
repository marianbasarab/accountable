"""Shared fixtures: a fresh database file per test, a fixed today, a client, and record builders."""

from datetime import date, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert

from backend.core.db import create_all, make_engine
from backend.crm.tables import activities, contacts, deals, organizations
from backend.main import create_app

TODAY = date(2026, 3, 18)


@pytest.fixture(autouse=True)
def fixed_today(monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TODAY", TODAY.isoformat())
    monkeypatch.delenv("ACCOUNTABLE_TEST", raising=False)


@pytest.fixture
def db_file(tmp_path):
    return str(tmp_path / "test.db")


@pytest.fixture
def app(db_file):
    return create_app(db_file, seed_on_start=False)


@pytest.fixture
def client(app):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def engine(app, client):
    """The engine behind `app`, with its tables created."""
    return app.state.engine


@pytest.fixture
def conn(engine):
    with engine.begin() as connection:
        yield connection


@pytest.fixture
def bare_engine(db_file):
    """An engine with the tables created, without an app."""
    engine = make_engine(db_file)
    create_all(engine)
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
