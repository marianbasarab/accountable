"""The dashboard against a small hand-made data set. Today is 2026-03-18, so the 12 months
run from April 2025 to March 2026."""

from datetime import date, datetime

import pytest

from backend.tests.conftest import (
    TODAY,
    make_activity,
    make_contact,
    make_deal,
    make_org,
)


@pytest.fixture
def dashboard(client, engine):
    with engine.begin() as conn:
        org = make_org(conn)
        contact = make_contact(conn, organization_id=org)
        deal = lambda name, stage, value, probability, close: make_deal(
            conn,
            org,
            name,
            stage=stage,
            value=value,
            probability=probability,
            close_date=close,
        )
        # Open deals: 100,000 across four, expected 1,000 + 5,000 + 15,000 + 32,000.
        deal("N1", "new", 10_000, 10, date(2026, 4, 1))
        deal("Q1", "qualified", 20_000, 25, date(2026, 4, 1))
        deal("P1", "proposal", 30_000, 50, date(2026, 4, 1))
        deal(
            "G1", "negotiation", 40_000, 80, date(2026, 2, 1)
        )  # late, hand-set probability
        # Won: four in the window (24,000), one 13 months ago left out.
        deal(
            "W1", "won", 5_000, 100, date(2026, 3, 1)
        )  # first day of the current month
        deal("W2", "won", 7_000, 100, date(2025, 4, 30))  # last day of the first month
        deal("W3", "won", 9_000, 100, date(2025, 4, 1))  # first day of the first month
        deal("W4", "won", 11_000, 100, date(2025, 3, 31))  # 13 months ago
        deal("W5", "won", 3_000, 100, date(2025, 12, 31))
        # Lost: one in the window, one before it.
        deal("L1", "lost", 50_000, 0, date(2026, 2, 10))
        deal("L2", "lost", 1_000, 0, date(2025, 2, 1))

        # Twelve activities on March 1 to 12, A1 oldest; some with follow-ups.
        follow_ups = {
            1: (date(2026, 3, 10), False),  # 8 days overdue
            2: (date(2026, 3, 15), False),  # 3 days overdue
            3: (date(2026, 3, 18), False),  # due today
            4: (date(2026, 3, 25), False),  # day 7: in
            5: (date(2026, 3, 26), False),  # day 8: out
            6: (date(2026, 3, 12), True),  # done: out
            7: (date(2026, 3, 15), False),  # same date as A2, logged later
        }
        for n in range(1, 13):
            follow_up, done = follow_ups.get(n, (None, False))
            make_activity(
                conn,
                f"A{n}",
                type="note",
                contact_id=contact,
                occurred_at=datetime(2026, 3, n, 9, 0),
                follow_up_date=follow_up,
                follow_up_done=done,
            )
    return client.get("/api/dashboard").json()


def test_today(dashboard):
    assert dashboard["today"] == TODAY.isoformat()


def test_the_four_figures(dashboard):
    assert dashboard["figures"] == {
        "open_pipeline": 100_000,
        "open_deal_count": 4,
        "expected_revenue": 53_000,
        "won_value": 24_000,
        "won_count": 4,
        "lost_count": 1,
        "win_rate": 80,
    }


def test_revenue_and_deals_won_for_each_of_the_12_months(dashboard):
    months = dashboard["months"]
    assert [m["month"] for m in months] == [
        "2025-04",
        "2025-05",
        "2025-06",
        "2025-07",
        "2025-08",
        "2025-09",
        "2025-10",
        "2025-11",
        "2025-12",
        "2026-01",
        "2026-02",
        "2026-03",
    ]
    by_month = {m["month"]: (m["won_value"], m["won_count"]) for m in months}
    assert by_month["2025-04"] == (16_000, 2)
    assert by_month["2025-12"] == (3_000, 1)
    assert by_month["2026-03"] == (5_000, 1)
    assert sum(v for v, _ in by_month.values()) == 24_000
    assert sum(c for _, c in by_month.values()) == 4


def test_open_value_by_stage(dashboard):
    assert dashboard["stages"] == [
        {"stage": "new", "value": 10_000, "count": 1},
        {"stage": "qualified", "value": 20_000, "count": 1},
        {"stage": "proposal", "value": 30_000, "count": 1},
        {"stage": "negotiation", "value": 40_000, "count": 1},
    ]


def test_funnel_leaves_lost_deals_out(dashboard):
    assert dashboard["funnel"] == [
        {"stage": "new", "value": 124_000, "share": 100},
        {"stage": "qualified", "value": 114_000, "share": 92},
        {"stage": "proposal", "value": 94_000, "share": 76},
        {"stage": "negotiation", "value": 64_000, "share": 52},
        {"stage": "won", "value": 24_000, "share": 19},
    ]


def test_follow_ups_overdue_first_oldest_first(dashboard):
    rows = dashboard["follow_ups"]
    assert [r["description"] for r in rows] == ["A1", "A2", "A7", "A3", "A4"]
    assert [r["is_overdue"] for r in rows] == [True, True, True, False, False]
    assert rows[0]["contact_name"] == "Jane Doe"


def test_the_10_newest_entries(dashboard):
    assert [r["description"] for r in dashboard["recent"]] == [
        f"A{n}" for n in range(12, 2, -1)
    ]


def test_empty_database(client):
    data = client.get("/api/dashboard").json()
    assert data["figures"]["win_rate"] is None
    assert data["figures"]["open_pipeline"] == 0
    assert all(step["share"] == 0 for step in data["funnel"])
    assert data["follow_ups"] == [] and data["recent"] == []
    assert len(data["months"]) == 12
