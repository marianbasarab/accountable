from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from backend.core.auth import User
from backend.core.users import person_name, users
from backend.tests.conftest import KIM, PAT, signed_in_headers


def saved_people(engine) -> list[tuple]:
    with engine.connect() as conn:
        return conn.execute(
            select(users.c.id, users.c.email, users.c.name).order_by(users.c.id)
        ).all()


def test_the_first_request_adds_the_person(client, engine):
    assert saved_people(engine) == []
    client.get("/api/me")
    assert saved_people(engine) == [(PAT.id, PAT.email, PAT.name)]


def test_a_changed_name_or_email_updates_the_row(started_app, engine):
    renamed = User(PAT.id, "pat.lee@accountable.test", "Patricia Lee")
    for person in (PAT, renamed):
        TestClient(started_app, headers=signed_in_headers(person)).get("/api/me")
    assert saved_people(engine) == [(PAT.id, renamed.email, renamed.name)]


def test_an_unchanged_token_does_not_write(client, engine):
    client.get("/api/me")
    with engine.begin() as conn:
        conn.execute(delete(users))
    client.get("/api/me")
    assert saved_people(engine) == []


def test_a_person_without_a_name_is_shown_by_their_email(client, other_client, engine):
    client.get("/api/me")
    other_client.get("/api/me")
    people = users.alias("people")
    with engine.connect() as conn:
        shown = conn.execute(
            select(people.c.id, person_name(people)).order_by(people.c.id)
        ).all()
    assert shown == [(KIM.id, KIM.email), (PAT.id, PAT.name)]
