"""The FastAPI app."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.exception_handlers import http_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from backend.core import config
from backend.core.auth import (
    KeySource,
    LocalTokens,
    SupabaseTokens,
    TokenChecker,
    current_user,
    local_router,
    public_router,
    signed_in_router,
)
from backend.core.db import make_engine
from backend.core.migrate import migrate
from backend.crm import routers as crm_routers
from backend.crm.seed import seed_if_empty

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"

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


# The page is checked again on every load (cheap, with its ETag), so a new build shows at once.
# Files under /assets have hashed names, so a cached copy is never stale.
REVALIDATE = {"Cache-Control": "no-cache"}
FOREVER = "public, max-age=31536000, immutable"


class _HashedAssets(StaticFiles):
    def file_response(self, *args, **kwargs) -> Response:
        response = super().file_response(*args, **kwargs)
        response.headers["Cache-Control"] = FOREVER
        return response


def _serve_frontend(app: FastAPI, dist: Path) -> None:
    """Serve the built frontend: its files, and the page for any other path outside /api,
    so links and refreshes work. Unknown /api paths and missing assets stay 404s."""
    index = dist / "index.html"
    if not index.is_file():
        return
    if (dist / "assets").is_dir():
        app.mount("/assets", _HashedAssets(directory=dist / "assets"), name="assets")

    @app.exception_handler(StarletteHTTPException)
    async def _page_for_unknown_paths(request: Request, exc: StarletteHTTPException):
        path = request.url.path
        is_page = (
            exc.status_code == 404
            and request.method in ("GET", "HEAD")
            and not path.startswith(("/api/", "/assets/"))
            and path != "/api"
        )
        if not is_page:
            return await http_exception_handler(request, exc)
        file = (dist / path.lstrip("/")).resolve()
        if file.is_file() and file.is_relative_to(dist.resolve()):
            return FileResponse(file, headers=REVALIDATE)
        return FileResponse(index, headers=REVALIDATE)


def _sign_in_settings(local_mode: bool | None) -> config.Supabase | None:
    """The Supabase settings, or None for local mode. Raises a SettingsError if it can't start."""
    if local_mode is None:
        config.check_can_start()
        local_mode = config.local_mode()
    return None if local_mode else config.supabase()


def create_app(
    database_url: str | None = None,
    seed_on_start: bool = True,
    test_mode: bool | None = None,
    local_mode: bool | None = None,
    keys: KeySource | None = None,
    frontend_dist: Path = FRONTEND_DIST,
) -> FastAPI:
    """Build the app on the database at `database_url` (default: from the settings).

    `local_mode` (default: from the settings) chooses local sign-in or Supabase's, and `keys`
    replaces Supabase's public keys, for tests. `test_mode` (default: ACCOUNTABLE_TEST) mounts
    the endpoints for the end-to-end tests. Raises a SettingsError when the settings are wrong.
    """
    supabase = _sign_in_settings(local_mode)
    if test_mode is None:
        test_mode = config.test_mode()
    engine = make_engine(database_url or config.database_url())

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        migrate(engine)
        if seed_on_start:
            seed_if_empty(engine)
        yield
        engine.dispose()

    app = FastAPI(title="Accountable", lifespan=lifespan)
    tokens: TokenChecker = (
        LocalTokens() if supabase is None else SupabaseTokens(supabase.url, keys)
    )
    app.state.engine = engine
    app.state.supabase = supabase
    app.state.tokens = tokens
    app.state.people_seen = {}

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_request: Request, exc: RequestValidationError):
        errors = exc.errors()
        detail = "; ".join(_readable(e) for e in errors) or "Invalid request"
        return JSONResponse(status_code=422, content={"detail": detail})

    app.include_router(health, prefix="/api")
    app.include_router(public_router, prefix="/api")
    if supabase is None:
        app.include_router(local_router, prefix="/api")
    signed_in = [Depends(current_user)]
    app.include_router(signed_in_router, prefix="/api", dependencies=signed_in)
    for router in crm_routers:
        app.include_router(router, prefix="/api", dependencies=signed_in)
    if test_mode:
        from backend.testing import router as testing_router

        app.include_router(testing_router, prefix="/api", include_in_schema=False)
    _serve_frontend(app, frontend_dist)
    return app


def _app_or_exit() -> FastAPI:
    """The app from the settings, or a stop with the settings error's sentence."""
    try:
        return create_app()
    except config.SettingsError as error:
        raise SystemExit(f"Accountable can't start: {error}") from None


_app: FastAPI | None = None


def __getattr__(name: str) -> FastAPI:
    """`backend.main:app`, built when Uvicorn first asks for it rather than on import, so
    importing this module (as the tests do) never reads the shell's settings."""
    global _app
    if name != "app":
        raise AttributeError(name)
    if _app is None:
        _app = _app_or_exit()
    return _app
