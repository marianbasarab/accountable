"""Every dashboard figure, worked out from the database on each request (DB1 to DB8)."""

from datetime import date, timedelta

from fastapi import APIRouter
from sqlalchemy import select

from backend.core import config
from backend.core.db import Conn
from backend.crm import rules
from backend.crm.activities import activity_select, newest_first, to_activity
from backend.crm.schemas import (
    Dashboard,
    DashboardFigures,
    DashboardMonth,
    DashboardStage,
    FunnelStep,
)
from backend.crm.tables import activities, deals

router = APIRouter(tags=["dashboard"])

RECENT_COUNT = 10
FUNNEL_STAGES = ("new", "qualified", "proposal", "negotiation", "won")


def _percent(part: int, whole: int) -> int:
    """`part` as a whole percentage of `whole`, halves rounded up."""
    return (200 * part + whole) // (2 * whole)


def last_12_months(today: date) -> list[tuple[int, int]]:
    """(year, month) for the last 12 months, the current month last."""
    months = []
    for back in range(11, -1, -1):
        total = today.year * 12 + today.month - 1 - back
        months.append((total // 12, total % 12 + 1))
    return months


@router.get("/dashboard")
def read_dashboard(conn: Conn) -> Dashboard:
    today = config.today()
    months = last_12_months(today)
    in_window = set(months)
    rows = conn.execute(
        select(deals.c.stage, deals.c.value, deals.c.probability, deals.c.close_date)
    ).all()

    def closed_in_window(row, stage: str) -> bool:
        return (
            row.stage == stage
            and (row.close_date.year, row.close_date.month) in in_window
        )

    open_deals = [row for row in rows if rules.is_open(row.stage)]
    won = [row for row in rows if closed_in_window(row, "won")]
    lost = [row for row in rows if closed_in_window(row, "lost")]

    figures = DashboardFigures(
        open_pipeline=sum(row.value for row in open_deals),
        open_deal_count=len(open_deals),
        expected_revenue=(sum(row.value * row.probability for row in open_deals) + 50)
        // 100,
        won_value=sum(row.value for row in won),
        won_count=len(won),
        lost_count=len(lost),
        win_rate=_percent(len(won), len(won) + len(lost)) if won or lost else None,
    )

    by_month = [
        DashboardMonth(
            month=f"{year:04d}-{month:02d}",
            won_value=sum(
                row.value
                for row in won
                if (row.close_date.year, row.close_date.month) == (year, month)
            ),
            won_count=sum(
                1
                for row in won
                if (row.close_date.year, row.close_date.month) == (year, month)
            ),
        )
        for year, month in months
    ]

    stages = [
        DashboardStage(
            stage=stage,
            value=sum(row.value for row in open_deals if row.stage == stage),
            count=sum(1 for row in open_deals if row.stage == stage),
        )
        for stage in rules.OPEN_STAGES
    ]

    # DB5: open deals and deals won in the window; lost deals are left out (decision 1).
    reached = open_deals + won
    funnel_values = [
        sum(
            row.value
            for row in reached
            if rules.STAGES.index(row.stage) >= rules.STAGES.index(stage)
        )
        for stage in FUNNEL_STAGES
    ]
    funnel = [
        FunnelStep(
            stage=stage,
            value=value,
            share=_percent(value, funnel_values[0]) if funnel_values[0] else 0,
        )
        for stage, value in zip(FUNNEL_STAGES, funnel_values)
    ]

    # DB6: not done, overdue or due in the next 7 days; overdue first, oldest first, then by date.
    due = conn.execute(
        activity_select()
        .where(
            activities.c.follow_up_date.is_not(None),
            activities.c.follow_up_done.is_(False),
            activities.c.follow_up_date <= today + timedelta(days=rules.DUE_SOON_DAYS),
        )
        .order_by(
            activities.c.follow_up_date, activities.c.occurred_at, activities.c.id
        )
    )

    recent = conn.execute(newest_first(activity_select()).limit(RECENT_COUNT))

    return Dashboard(
        today=today,
        figures=figures,
        months=by_month,
        stages=stages,
        funnel=funnel,
        follow_ups=[to_activity(row) for row in due],
        recent=[to_activity(row) for row in recent],
    )
