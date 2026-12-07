"""Settings read from the environment, and the app's only source of today's date."""

import os
from datetime import date, datetime


def db_path() -> str:
    """Where the SQLite database file lives."""
    return os.environ.get("ACCOUNTABLE_DB", "data/accountable.db")


def test_mode() -> bool:
    """True when the end-to-end tests run the app, which turns on the reset endpoint."""
    return os.environ.get("ACCOUNTABLE_TEST") == "1"


def today() -> date:
    """Today's local date, or the date fixed by ACCOUNTABLE_TODAY (YYYY-MM-DD) for tests."""
    fixed = os.environ.get("ACCOUNTABLE_TODAY")
    if fixed:
        return date.fromisoformat(fixed)
    return date.today()


def now() -> datetime:
    """The current local time on today's date, to the second."""
    current = datetime.now().replace(microsecond=0)
    return datetime.combine(today(), current.time())
