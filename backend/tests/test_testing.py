from fastapi.testclient import TestClient

from backend.main import create_app


def test_reset_endpoint_is_absent_without_test_mode(db_file):
    with TestClient(create_app(db_file, seed_on_start=False)) as client:
        assert client.post("/api/test/reset").status_code in (404, 405)


def test_reset_endpoint_restores_the_sample_data(db_file, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TEST", "1")
    with TestClient(create_app(db_file)) as client:
        first = client.get("/api/organizations").json()
        assert len(first) == 20
        client.delete(f"/api/organizations/{first[0]['id']}")
        client.post("/api/organizations", json={"name": "Extra"})
        assert client.post("/api/test/reset").status_code == 200
        after = client.get("/api/organizations").json()
        assert [o["name"] for o in after] == [o["name"] for o in first]
