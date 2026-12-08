"""The FastAPI app."""

from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from backend.core import config
from backend.core.db import create_all, make_engine
from backend.crm import routers as crm_routers
from backend.crm.seed import seed_if_empty

health = APIRouter()


@health.get("/health")
def get_health() -> dict[str, str]:
    return {"status": "ok"}


def _readable(error: dict) -> str:
    """One validation error as a plain sentence, such as "Name is required"."""
    field = [
        str(part)
        for part in error.get("loc", [])
        if part not in ("body", "query", "path")
    ]
    label = " ".join(field).replace("_", " ").capitalize() if field else ""
    message = error.get("msg", "Invalid value").removeprefix("Value error, ")
    if not label:
        return message
    if message in ("Field required", "is required"):
        return f"{label} is required"
    return f"{label}: {message[0].lower()}{message[1:]}"


def create_app(
    db_path: str | None = None,
    seed_on_start: bool = True,
    test_mode: bool | None = None,
) -> FastAPI:
    """Build the app on the database at `db_path` (default: ACCOUNTABLE_DB).

    `test_mode` (default: ACCOUNTABLE_TEST) mounts the reset endpoint for the end-to-end tests.
    """
    if test_mode is None:
        test_mode = config.test_mode()
    engine = make_engine(db_path or config.db_path())

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        create_all(engine)
        if seed_on_start:
            seed_if_empty(engine)
        yield
        engine.dispose()

    app = FastAPI(title="Accountable", lifespan=lifespan)
    app.state.engine = engine

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_request: Request, exc: RequestValidationError):
        errors = exc.errors()
        detail = "; ".join(_readable(e) for e in errors) or "Invalid request"
        return JSONResponse(status_code=422, content={"detail": detail})

    app.include_router(health, prefix="/api")
    for router in crm_routers:
        app.include_router(router, prefix="/api")
    if test_mode:
        from backend.testing import router as testing_router

        app.include_router(testing_router, prefix="/api", include_in_schema=False)
    return app


app = create_app()
