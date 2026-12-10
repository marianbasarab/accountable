"""Endpoints for the end-to-end tests. Only mounted when ACCOUNTABLE_TEST=1."""

from datetime import timedelta

from fastapi import APIRouter, Request

from backend.core.auth import LOCAL_PEOPLE, LocalSession, as_person, issue_local_token
from backend.crm.seed import reset as reset_to_sample_data

router = APIRouter()


@router.post("/test/reset")
def reset(request: Request) -> dict[str, str]:
    reset_to_sample_data(request.app.state.engine)
    # The people are gone with the tables, so each is saved again on their next request.
    request.app.state.people_seen.clear()
    return {"status": "reset"}


@router.post("/test/expired-token")
def expired_token() -> LocalSession:
    """A correctly signed token for Sam Rivera that ran out an hour ago, for the ended session."""
    sam = LOCAL_PEOPLE["sam@accountable.test"]
    token, expires_at = issue_local_token(sam, lifetime=-timedelta(hours=1))
    return LocalSession(access_token=token, expires_at=expires_at, user=as_person(sam))
