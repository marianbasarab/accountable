"""Settings read from the environment, and the app's only source of today's date and the time."""

import os
from dataclasses import dataclass
from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

SUPABASE_SETTINGS = ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")


class SettingsError(Exception):
    """A setting is missing or wrong, so the app can't start. Its message says what to fix."""


@dataclass(frozen=True)
class Supabase:
    url: str
    publishable_key: str
    database_url: str


def _setting(name: str) -> str | None:
    """A setting's value, with an empty one (as `.env.example` leaves them) counted as unset."""
    return os.environ.get(name, "").strip() or None


def _on(name: str) -> bool:
    return _setting(name) == "1"


def _listed(names: list[str]) -> str:
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} and {names[-1]}"


def supabase() -> Supabase | None:
    """The Supabase settings, None when none are set, or a SettingsError naming the missing."""
    values = {name: _setting(name) for name in SUPABASE_SETTINGS}
    missing = [name for name, value in values.items() if value is None]
    if len(missing) == len(SUPABASE_SETTINGS):
        return None
    if missing:
        raise SettingsError(
            f"Missing {_listed(missing)}. Set all of {_listed(list(SUPABASE_SETTINGS))} "
            "to use Supabase, or none of them for local mode."
        )
    return Supabase(
        url=values["SUPABASE_URL"] or "",
        publishable_key=values["SUPABASE_PUBLISHABLE_KEY"] or "",
        database_url=values["DATABASE_URL"] or "",
    )


def test_mode() -> bool:
    """True when the end-to-end tests run the app, which turns on the test endpoints."""
    return _on("ACCOUNTABLE_TEST")


def local_mode() -> bool:
    """True without the Supabase settings, or when ACCOUNTABLE_LOCAL or ACCOUNTABLE_TEST is 1
    whatever else is set (decision 15)."""
    if _on("ACCOUNTABLE_LOCAL") or test_mode():
        return True
    return supabase() is None


def require_supabase() -> bool:
    """True for `npm start`, which must never fall back to local mode."""
    return _on("ACCOUNTABLE_REQUIRE_SUPABASE")


def check_can_start() -> None:
    """Raise a SettingsError if the settings don't allow the app to start."""
    timezone()
    if local_mode() and require_supabase():
        raise SettingsError(
            f"Missing {_listed(list(SUPABASE_SETTINGS))}. The built app needs Supabase: "
            "local mode is for development and tests only."
        )


def db_path() -> str:
    """Where local mode's SQLite database file lives."""
    return _setting("ACCOUNTABLE_DB") or "data/accountable.db"


def database_url() -> str:
    """The database to use: Supabase's Postgres, or the SQLite file in local mode."""
    settings = None if local_mode() else supabase()
    if settings is None:
        return f"sqlite:///{db_path()}"
    url = settings.database_url
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


def timezone() -> ZoneInfo | None:
    """The team's time zone, from ACCOUNTABLE_TIMEZONE, or None for the computer's own."""
    name = _setting("ACCOUNTABLE_TIMEZONE")
    if name is None:
        return None
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        raise SettingsError(
            f"ACCOUNTABLE_TIMEZONE is {name!r}, which isn't a time zone. "
            "Use a name such as Europe/London."
        ) from None


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _local_now() -> datetime:
    """The time now in the team's time zone, or the computer's, without a time zone attached."""
    return _utc_now().astimezone(timezone()).replace(tzinfo=None)


def today() -> date:
    """Today's date in the team's time zone (decision 5), or the date fixed by
    ACCOUNTABLE_TODAY (YYYY-MM-DD) for tests."""
    fixed = _setting("ACCOUNTABLE_TODAY")
    if fixed:
        return date.fromisoformat(fixed)
    return _local_now().date()


def now() -> datetime:
    """The time now on today's date, to the second: the one clock for every timestamp."""
    current = _local_now().replace(microsecond=0)
    return datetime.combine(today(), current.time())
