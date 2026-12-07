"""An endpoint for the end-to-end tests to reset the data. Only mounted when ACCOUNTABLE_TEST=1."""

from fastapi import APIRouter, Request

from backend.crm.seed import reset as reset_to_sample_data

router = APIRouter()


@router.post("/test/reset")
def reset(request: Request) -> dict[str, str]:
    reset_to_sample_data(request.app.state.engine)
    return {"status": "reset"}
