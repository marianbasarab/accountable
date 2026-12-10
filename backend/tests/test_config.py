from datetime import UTC, date, datetime

import pytest

from backend.core import config
from backend.core.config import SettingsError
from backend.main import _app_or_exit, create_app

SUPABASE = {
    "DATABASE_URL": "postgresql://owner:pw@db.example.supabase.co:5432/postgres",
    "SUPABASE_URL": "https://project.supabase.co",
    "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_example",
}


def set_settings(monkeypatch, **values):
    for name, value in values.items():
        monkeypatch.setenv(name, value)


def test_no_settings_is_local_mode():
    assert config.supabase() is None
    assert config.local_mode()
    assert config.database_url() == "sqlite:///data/accountable.db"


def test_local_mode_uses_accountable_db(monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_DB", "data/local.db")
    assert config.database_url() == "sqlite:///data/local.db"


def test_empty_settings_count_as_unset(monkeypatch):
    set_settings(monkeypatch, **dict.fromkeys(SUPABASE, ""))
    assert config.local_mode()


def test_all_three_is_supabase_mode(monkeypatch):
    set_settings(monkeypatch, **SUPABASE)
    assert not config.local_mode()
    settings = config.supabase()
    assert settings is not None
    assert settings.url == "https://project.supabase.co"
    assert settings.publishable_key == "sb_publishable_example"


def test_postgres_urls_get_the_psycopg_driver(monkeypatch):
    set_settings(monkeypatch, **SUPABASE)
    assert config.database_url() == (
        "postgresql+psycopg://owner:pw@db.example.supabase.co:5432/postgres"
    )
    monkeypatch.setenv("DATABASE_URL", "postgres://owner:pw@host/postgres")
    assert config.database_url() == "postgresql+psycopg://owner:pw@host/postgres"


@pytest.mark.parametrize(
    "present, message",
    [
        (["SUPABASE_URL"], "Missing DATABASE_URL and SUPABASE_PUBLISHABLE_KEY."),
        (
            ["DATABASE_URL", "SUPABASE_URL"],
            "Missing SUPABASE_PUBLISHABLE_KEY.",
        ),
    ],
)
def test_some_settings_name_the_missing_ones(monkeypatch, present, message):
    set_settings(monkeypatch, **{name: SUPABASE[name] for name in present})
    with pytest.raises(SettingsError, match=message):
        config.local_mode()
    with pytest.raises(SettingsError, match=message):
        create_app("sqlite://")


@pytest.mark.parametrize("forced", ["ACCOUNTABLE_TEST", "ACCOUNTABLE_LOCAL"])
def test_forced_local_mode_whatever_else_is_set(monkeypatch, forced):
    set_settings(monkeypatch, **SUPABASE, **{forced: "1"})
    assert config.local_mode()
    assert config.database_url().startswith("sqlite:///")
    assert create_app("sqlite://").state.supabase is None


def test_forced_local_mode_even_with_some_settings(monkeypatch):
    set_settings(monkeypatch, SUPABASE_URL=SUPABASE["SUPABASE_URL"])
    monkeypatch.setenv("ACCOUNTABLE_LOCAL", "1")
    assert config.local_mode()


def test_require_supabase_refuses_local_mode(monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_REQUIRE_SUPABASE", "1")
    with pytest.raises(SettingsError, match="local mode is for development and tests"):
        create_app("sqlite://")
    with pytest.raises(
        SystemExit, match="Accountable can't start: Missing DATABASE_URL"
    ):
        _app_or_exit()


def test_require_supabase_starts_with_the_settings(monkeypatch):
    set_settings(monkeypatch, **SUPABASE, ACCOUNTABLE_REQUIRE_SUPABASE="1")
    assert create_app("sqlite://").state.supabase is not None


def test_a_wrong_time_zone_stops_the_start(monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TIMEZONE", "Mars/Olympus")
    with pytest.raises(SettingsError, match="ACCOUNTABLE_TIMEZONE is 'Mars/Olympus'"):
        create_app("sqlite://")


# 23:30 UTC on 1 June is 11:30 on 2 June in Auckland (UTC+12) and 16:30 on 1 June in Los Angeles.
INSTANT = datetime(2026, 6, 1, 23, 30, 15, 123456, tzinfo=UTC)


@pytest.fixture
def at_instant(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_TODAY")
    monkeypatch.setattr(config, "_utc_now", lambda: INSTANT)


@pytest.mark.parametrize(
    "zone, day, time",
    [
        ("Pacific/Auckland", date(2026, 6, 2), datetime(2026, 6, 2, 11, 30, 15)),
        ("America/Los_Angeles", date(2026, 6, 1), datetime(2026, 6, 1, 16, 30, 15)),
    ],
)
def test_today_and_now_follow_the_time_zone(monkeypatch, at_instant, zone, day, time):
    monkeypatch.setenv("ACCOUNTABLE_TIMEZONE", zone)
    assert config.today() == day
    assert config.now() == time


def test_without_a_time_zone_today_is_the_local_date(at_instant):
    local = INSTANT.astimezone().replace(tzinfo=None, microsecond=0)
    assert config.today() == local.date()
    assert config.now() == local


def test_a_fixed_today_keeps_the_time_of_day(monkeypatch, at_instant):
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "2026-03-18")
    monkeypatch.setenv("ACCOUNTABLE_TIMEZONE", "Pacific/Auckland")
    assert config.now() == datetime(2026, 3, 18, 11, 30, 15)
