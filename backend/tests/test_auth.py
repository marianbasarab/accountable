import base64
import json
import re
import time
from datetime import timedelta

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from jwt.algorithms import ECAlgorithm

from backend.core.auth import (
    LOCAL_ISSUER,
    LOCAL_SIGNING_KEY,
    NO_MATCH,
    SIGN_IN,
    SupabaseTokens,
    User,
    issue_local_token,
)
from backend.main import create_app
from backend.tests.conftest import PAT

SUPABASE_URL = "https://project.supabase.co"
SUPABASE_SETTINGS = {
    "DATABASE_URL": "postgresql://owner:pw@db.project.supabase.co:5432/postgres",
    "SUPABASE_URL": SUPABASE_URL,
    "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_example",
}
NEEDS_NO_TOKEN = {"/api/health", "/api/config", "/api/local/sign-in"}

PROJECT_KEY = ec.generate_private_key(ec.SECP256R1())
ANOTHER_KEY = ec.generate_private_key(ec.SECP256R1())


class ProjectKeys:
    """Stands in for Supabase's published keys: always the project's public key."""

    def get_signing_key_from_jwt(self, token: str) -> jwt.PyJWK:
        jwk = ECAlgorithm.to_jwk(PROJECT_KEY.public_key(), as_dict=True)
        return jwt.PyJWK(jwk, algorithm="ES256")


class UnreachableKeys:
    def get_signing_key_from_jwt(self, token: str) -> jwt.PyJWK:
        raise jwt.PyJWKClientConnectionError("Fail to fetch data from the url")


def supabase_claims(**changes) -> dict:
    now = int(time.time())
    claims = {
        "sub": "0f9c-supabase-person",
        "email": "ana@example.com",
        "user_metadata": {"display_name": "Ana Silva"},
        "aud": "authenticated",
        "iss": f"{SUPABASE_URL}/auth/v1",
        "role": "authenticated",
        "iat": now,
        "exp": now + 3600,
    }
    return {**claims, **changes}


def supabase_token(key=PROJECT_KEY, **changes) -> str:
    return jwt.encode(
        supabase_claims(**changes), key, algorithm="ES256", headers={"kid": "k1"}
    )


def unsigned_token(claims: dict) -> str:
    def part(value: dict) -> str:
        raw = json.dumps(value).encode()
        return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()

    return f"{part({'alg': 'none', 'typ': 'JWT'})}.{part(claims)}."


def local_claims(**changes) -> dict:
    now = int(time.time())
    claims = {
        "sub": PAT.id,
        "email": PAT.email,
        "aud": "authenticated",
        "iss": LOCAL_ISSUER,
        "exp": now + 3600,
    }
    return {**claims, **changes}


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def local_mode_bad_tokens() -> dict[str, dict[str, str]]:
    expired, _ = issue_local_token(PAT, lifetime=-timedelta(minutes=5))
    return {
        "no token": {},
        "not bearer": {"Authorization": "Basic cGF0OnB3"},
        "malformed": bearer("not-a-token"),
        "expired": bearer(expired),
        "another key": bearer(jwt.encode(local_claims(), "x" * 40, algorithm="HS256")),
        "alg none": bearer(unsigned_token(local_claims())),
        "another audience": bearer(
            jwt.encode(local_claims(aud="anon"), LOCAL_SIGNING_KEY, algorithm="HS256")
        ),
    }


def supabase_mode_bad_tokens() -> dict[str, dict[str, str]]:
    local_token, _ = issue_local_token(PAT)
    return {
        "no token": {},
        "malformed": bearer("not-a-token"),
        "expired": bearer(supabase_token(exp=int(time.time()) - 300)),
        "another key": bearer(supabase_token(key=ANOTHER_KEY)),
        "alg none": bearer(unsigned_token(supabase_claims())),
        "another audience": bearer(supabase_token(aud="anon")),
        "another project": bearer(
            supabase_token(iss="https://other.supabase.co/auth/v1")
        ),
        "no email": bearer(supabase_token(email=None)),
        "local mode token": bearer(local_token),
    }


def api_routes() -> list[tuple[str, str]]:
    """Every API route and method the app publishes, so a route added later is checked too."""
    app = create_app("sqlite://", seed_on_start=False, test_mode=False, local_mode=True)
    return sorted(
        (method.upper(), path)
        for path, operations in app.openapi()["paths"].items()
        if path not in NEEDS_NO_TOKEN
        for method in operations
    )


SIGNED_IN_ROUTES = api_routes()


@pytest.fixture
def supabase_app(monkeypatch, db_url):
    for name, value in SUPABASE_SETTINGS.items():
        monkeypatch.setenv(name, value)
    app = create_app(db_url, seed_on_start=False, keys=ProjectKeys())
    with TestClient(app):
        yield app


@pytest.fixture
def supabase_client(supabase_app):
    return TestClient(supabase_app)


def test_the_route_list_covers_the_people_routes():
    paths = {path for _method, path in SIGNED_IN_ROUTES}
    assert {"/api/me", "/api/organizations", "/api/dashboard"} <= paths


def _call(client: TestClient, method: str, path: str, headers: dict[str, str]):
    return client.request(method, re.sub(r"\{[^}]+\}", "1", path), headers=headers)


@pytest.mark.parametrize("method, path", SIGNED_IN_ROUTES)
def test_local_mode_refuses_every_route_without_a_valid_token(
    anon_client, method, path
):
    for case, headers in local_mode_bad_tokens().items():
        response = _call(anon_client, method, path, headers)
        assert response.status_code == 401, (case, response.text)
        assert response.json() == {"detail": SIGN_IN}, case


@pytest.mark.parametrize("method, path", SIGNED_IN_ROUTES)
def test_supabase_mode_refuses_every_route_without_a_valid_token(
    supabase_client, method, path
):
    for case, headers in supabase_mode_bad_tokens().items():
        response = _call(supabase_client, method, path, headers)
        assert response.status_code == 401, (case, response.text)
        assert response.json() == {"detail": SIGN_IN}, case


def test_supabase_mode_takes_the_person_from_the_token(supabase_client):
    response = supabase_client.get("/api/me", headers=bearer(supabase_token()))
    assert response.status_code == 200
    assert response.json() == {
        "id": "0f9c-supabase-person",
        "name": "Ana Silva",
        "email": "ana@example.com",
    }


def test_supabase_mode_person_without_a_display_name(supabase_client):
    token = supabase_token(user_metadata={})
    assert supabase_client.get("/api/me", headers=bearer(token)).json()["name"] is None


def test_supabase_mode_works_with_records(supabase_client):
    headers = bearer(supabase_token())
    response = supabase_client.post(
        "/api/organizations", json={"name": "Signed in"}, headers=headers
    )
    assert response.status_code == 201


def test_unreachable_keys_are_not_a_sign_out(db_url, monkeypatch):
    for name, value in SUPABASE_SETTINGS.items():
        monkeypatch.setenv(name, value)
    app = create_app(db_url, seed_on_start=False, keys=UnreachableKeys())
    with TestClient(app) as client:
        response = client.get("/api/me", headers=bearer(supabase_token()))
    assert response.status_code == 503


def test_supabase_keys_come_from_the_project():
    tokens = SupabaseTokens(f"{SUPABASE_URL}/")
    assert tokens.issuer == f"{SUPABASE_URL}/auth/v1"
    assert isinstance(tokens.keys, jwt.PyJWKClient)
    assert tokens.keys.uri == f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json"


def test_health_and_config_need_no_token(anon_client):
    assert anon_client.get("/api/health").status_code == 200
    assert anon_client.get("/api/config").status_code == 200


def test_config_in_local_mode(anon_client):
    assert anon_client.get("/api/config").json() == {"mode": "local"}


def test_config_in_supabase_mode_gives_only_what_the_browser_needs(supabase_client):
    assert supabase_client.get("/api/config").json() == {
        "mode": "supabase",
        "supabase_url": SUPABASE_URL,
        "supabase_publishable_key": "sb_publishable_example",
    }


@pytest.mark.parametrize(
    "email, person",
    [
        ("sam@accountable.test", {"id": "local-sam", "name": "Sam Rivera"}),
        (" Jo@Accountable.test ", {"id": "local-jo", "name": "Jo Chen"}),
    ],
)
def test_local_sign_in_signs_in_both_stand_in_people(anon_client, email, person):
    response = anon_client.post(
        "/api/local/sign-in", json={"email": email, "password": "local-only"}
    )
    assert response.status_code == 200
    session = response.json()
    assert session["user"] == {**person, "email": email.strip().lower()}
    days_left = (session["expires_at"] - time.time()) / 86400
    assert 29.9 < days_left <= 30
    me = anon_client.get("/api/me", headers=bearer(session["access_token"]))
    assert me.json()["id"] == person["id"]


@pytest.mark.parametrize(
    "email, password",
    [("sam@accountable.test", "wrong"), ("someone@accountable.test", "local-only")],
)
def test_local_sign_in_refuses_a_wrong_email_or_password(anon_client, email, password):
    response = anon_client.post(
        "/api/local/sign-in", json={"email": email, "password": password}
    )
    assert response.status_code == 400
    assert response.json() == {"detail": NO_MATCH}


def test_local_sign_in_does_not_exist_in_supabase_mode(supabase_client):
    response = supabase_client.post(
        "/api/local/sign-in",
        json={"email": "sam@accountable.test", "password": "local-only"},
    )
    assert response.status_code == 404


def test_nothing_in_the_request_but_the_token_names_the_person(client):
    """AU6: a query or body naming another person changes nothing."""
    me = client.get("/api/me?id=test-kim&user_id=test-kim&email=kim@accountable.test")
    assert me.json() == {"id": PAT.id, "name": PAT.name, "email": PAT.email}
    naming_kim = client.post(
        "/api/organizations",
        json={"name": "Kim's", "created_by": "test-kim", "updated_by": "test-kim"},
    )
    assert naming_kim.status_code == 422
    response = client.post("/api/organizations", json={"name": "Mine"})
    assert response.json()["created_by"] == "Pat Lee"
    assert response.json()["updated_by"] == "Pat Lee"


def test_a_token_for_a_person_not_seen_before_is_accepted(anon_client):
    token, _ = issue_local_token(User("local-new", "new@accountable.test"))
    assert anon_client.get("/api/me", headers=bearer(token)).status_code == 200
