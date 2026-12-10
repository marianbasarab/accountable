import time

import pytest
from fastapi.testclient import TestClient

from backend.core.auth import SIGN_IN
from backend.main import create_app
from backend.tests.conftest import PAT, signed_in_headers


@pytest.fixture
def test_mode_client(db_url, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TEST", "1")
    with TestClient(create_app(db_url), headers=signed_in_headers(PAT)) as client:
        yield client


@pytest.mark.parametrize("path", ["/api/test/reset", "/api/test/expired-token"])
def test_test_endpoints_are_absent_without_test_mode(db_url, path):
    with TestClient(create_app(db_url, seed_on_start=False)) as client:
        assert client.post(path).status_code in (404, 405)


def test_reset_endpoint_restores_the_sample_data(test_mode_client):
    client = test_mode_client
    first = client.get("/api/organizations").json()
    assert len(first) == 20
    client.delete(f"/api/organizations/{first[0]['id']}")
    client.post("/api/organizations", json={"name": "Extra"})
    assert client.post("/api/test/reset").status_code == 200
    after = client.get("/api/organizations").json()
    assert [o["name"] for o in after] == [o["name"] for o in first]
    # The person is saved again after the reset, so their next change still works.
    assert client.post("/api/organizations", json={"name": "After"}).is_success


def test_the_expired_token_is_refused(test_mode_client):
    session = test_mode_client.post("/api/test/expired-token").json()
    assert session["user"]["id"] == "local-sam"
    assert session["expires_at"] < time.time()
    response = test_mode_client.get(
        "/api/me", headers={"Authorization": f"Bearer {session['access_token']}"}
    )
    assert response.status_code == 401
    assert response.json() == {"detail": SIGN_IN}
