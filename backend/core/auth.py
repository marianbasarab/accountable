"""Signing in: who the person behind a request is, taken from the token in its Authorization header.

With Supabase, tokens are Supabase's own, ES256 and checked against the project's public keys.
In local mode (decision 15) the backend signs and checks its own HS256 tokens for two stand-in
people. Routes get the person from `current_user` and nowhere else (AU6).
"""

import time
from dataclasses import dataclass
from datetime import timedelta
from typing import Annotated, Any, Literal, Protocol

import jwt
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from backend.core.users import save_user

SIGN_IN = "Sign in to continue."
NO_MATCH = "That email and password don't match an account."
UNREACHABLE = "Couldn't reach the sign-in service. Try again in a moment."
AUDIENCE = "authenticated"
LEEWAY = timedelta(seconds=30)
REQUIRED_CLAIMS = ["exp", "sub", "aud", "iss"]

# Local mode only. The key is in the repo on purpose: local mode holds no real data, and
# Supabase mode accepts only ES256 with the project's own keys, never this one.
LOCAL_SIGNING_KEY = "accountable-local-mode-only-never-used-with-supabase"
LOCAL_ISSUER = "accountable-local"
LOCAL_PASSWORD = "local-only"
LOCAL_SESSION = timedelta(days=30)

# Supabase rotates its keys rarely, so the key set is fetched again only for a key it lacks.
KEY_SET_LIFESPAN = timedelta(days=365)


@dataclass(frozen=True)
class User:
    id: str
    email: str
    name: str | None = None


LOCAL_PEOPLE = {
    person.email: person
    for person in (
        User("local-sam", "sam@accountable.test", "Sam Rivera"),
        User("local-jo", "jo@accountable.test", "Jo Chen"),
    )
}


class TokenChecker(Protocol):
    def check(self, token: str) -> dict[str, Any]:
        """The token's claims, or a `jwt.PyJWTError` when it isn't valid."""
        ...


class KeySource(Protocol):
    def get_signing_key_from_jwt(self, token: str) -> jwt.PyJWK: ...


class LocalTokens:
    """Checks the tokens local mode signs itself."""

    def check(self, token: str) -> dict[str, Any]:
        return jwt.decode(
            token,
            LOCAL_SIGNING_KEY,
            algorithms=["HS256"],
            audience=AUDIENCE,
            issuer=LOCAL_ISSUER,
            leeway=LEEWAY,
            options={"require": REQUIRED_CLAIMS},
        )


class SupabaseTokens:
    """Checks Supabase's tokens against the project's public keys.

    `keys` can be replaced, so the tests check Supabase-style tokens without the network.
    """

    def __init__(self, supabase_url: str, keys: KeySource | None = None):
        self.issuer = f"{supabase_url.rstrip('/')}/auth/v1"
        self.keys = keys or jwt.PyJWKClient(
            f"{self.issuer}/.well-known/jwks.json",
            lifespan=KEY_SET_LIFESPAN.total_seconds(),
            timeout=10,
        )

    def check(self, token: str) -> dict[str, Any]:
        signing_key = self.keys.get_signing_key_from_jwt(token)
        return jwt.decode(
            token,
            signing_key,
            algorithms=["ES256"],
            audience=AUDIENCE,
            issuer=self.issuer,
            leeway=LEEWAY,
            options={"require": REQUIRED_CLAIMS},
        )


def issue_local_token(
    user: User, lifetime: timedelta = LOCAL_SESSION
) -> tuple[str, int]:
    """A local-mode token for `user` and when it runs out, in seconds since the epoch."""
    issued_at = int(time.time())
    expires_at = issued_at + int(lifetime.total_seconds())
    claims = {
        "sub": user.id,
        "email": user.email,
        "user_metadata": {"display_name": user.name} if user.name else {},
        "aud": AUDIENCE,
        "iss": LOCAL_ISSUER,
        "iat": issued_at,
        "exp": expires_at,
    }
    return jwt.encode(claims, LOCAL_SIGNING_KEY, algorithm="HS256"), expires_at


def local_person(email: str, password: str) -> User | None:
    """The stand-in person with this email, if the password is local mode's."""
    if password != LOCAL_PASSWORD:
        return None
    return LOCAL_PEOPLE.get(email.strip().lower())


def _text(value: Any) -> str | None:
    """A claim's text without surrounding spaces, or None when it's missing, blank or not text."""
    if not isinstance(value, str):
        return None
    return value.strip() or None


def person_from_claims(claims: dict[str, Any]) -> User | None:
    """The person a token is for: its `sub`, `email` and `user_metadata.display_name`."""
    user_id, email = _text(claims.get("sub")), _text(claims.get("email"))
    if not user_id or not email:
        return None
    details = claims.get("user_metadata")
    name = _text(details.get("display_name")) if isinstance(details, dict) else None
    return User(user_id, email, name)


def keep_person_up_to_date(app: FastAPI, user: User) -> None:
    """Save the person, unless this app last saw them with the same email and name."""
    seen: dict[str, User] = app.state.people_seen
    if seen.get(user.id) == user:
        return
    with app.state.engine.begin() as conn:
        save_user(conn, user)
    seen[user.id] = user


def _signed_out() -> HTTPException:
    return HTTPException(
        status_code=401, detail=SIGN_IN, headers={"WWW-Authenticate": "Bearer"}
    )


_bearer = HTTPBearer(auto_error=False)


def current_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> User:
    """The person signed in, from the request's token, or a 401."""
    if credentials is None:
        raise _signed_out()
    tokens: TokenChecker = request.app.state.tokens
    try:
        claims = tokens.check(credentials.credentials)
    except jwt.PyJWKClientConnectionError:
        # Supabase's keys couldn't be fetched: the token may be fine, so don't sign them out.
        raise HTTPException(status_code=503, detail=UNREACHABLE) from None
    except jwt.PyJWTError:
        raise _signed_out() from None
    user = person_from_claims(claims)
    if user is None:
        raise _signed_out()
    keep_person_up_to_date(request.app, user)
    return user


# Routes take the person signed in as `user: CurrentUser`.
CurrentUser = Annotated[User, Depends(current_user)]


# The routes for signing in: /config needs no token, /me does, and /local/sign-in exists only in
# local mode (decision 15).


class Person(BaseModel):
    id: str
    name: str | None
    email: str


class LocalConfig(BaseModel):
    mode: Literal["local"] = "local"


class SupabaseConfig(BaseModel):
    mode: Literal["supabase"] = "supabase"
    supabase_url: str
    supabase_publishable_key: str


SignInConfig = Annotated[LocalConfig | SupabaseConfig, Field(discriminator="mode")]


class LocalSignIn(BaseModel):
    email: str
    password: str


class LocalSession(BaseModel):
    access_token: str
    expires_at: int
    user: Person


def as_person(user: User) -> Person:
    return Person(id=user.id, name=user.name, email=user.email)


public_router = APIRouter()
signed_in_router = APIRouter()
local_router = APIRouter()


@public_router.get("/config")
def get_config(request: Request) -> SignInConfig:
    """What the browser needs to sign in, and nothing else: never a secret."""
    settings = request.app.state.supabase
    if settings is None:
        return LocalConfig()
    return SupabaseConfig(
        supabase_url=settings.url, supabase_publishable_key=settings.publishable_key
    )


@signed_in_router.get("/me")
def get_me(user: CurrentUser) -> Person:
    return as_person(user)


@local_router.post("/local/sign-in")
def local_sign_in(body: LocalSignIn) -> LocalSession:
    user = local_person(body.email, body.password)
    if user is None:
        raise HTTPException(status_code=400, detail=NO_MATCH)
    token, expires_at = issue_local_token(user)
    return LocalSession(access_token=token, expires_at=expires_at, user=as_person(user))
