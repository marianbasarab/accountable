"""Business rules shared by several CRM records (spec R1 to R12, A5)."""

from datetime import date, timedelta

from sqlalchemy import Connection, insert, select, update

from backend.core import config
from backend.crm.tables import STAGES, activities, contacts, deals

__all__ = ["STAGES"]

OPEN_STAGES = ("new", "qualified", "proposal", "negotiation")
CLOSED_STAGES = ("won", "lost")
STAGE_LABELS = {
    "new": "New",
    "qualified": "Qualified",
    "proposal": "Proposal",
    "negotiation": "Negotiation",
    "won": "Won",
    "lost": "Lost",
}
USUAL_PROBABILITY = {
    "new": 10,
    "qualified": 25,
    "proposal": 50,
    "negotiation": 75,
    "won": 100,
    "lost": 0,
}
DUE_SOON_DAYS = 7


def is_open(stage: str) -> bool:
    return stage in OPEN_STAGES


def expected_revenue(value: int, probability: int) -> int:
    """R5: value times probability over 100, rounded to the nearest dollar (halves up)."""
    return (value * probability + 50) // 100


def is_late(stage: str, close_date: date, today: date) -> bool:
    """R6: open and its close date is before today."""
    return is_open(stage) and close_date < today


def is_overdue(follow_up_date: date | None, done: bool, today: date) -> bool:
    """R12: a follow-up not done whose date is before today."""
    return follow_up_date is not None and not done and follow_up_date < today


def is_due_soon(follow_up_date: date | None, done: bool, today: date) -> bool:
    """R12: a follow-up not done whose date is today or in the next 7 days."""
    return (
        follow_up_date is not None
        and not done
        and today <= follow_up_date <= today + timedelta(days=DUE_SOON_DAYS)
    )


def add_system_entry(
    conn: Connection,
    description: str,
    *,
    deal_id: int | None = None,
    contact_id: int | None = None,
) -> None:
    """A read-only timeline entry written by the app (A5), timed now."""
    conn.execute(
        insert(activities).values(
            type="system",
            description=description,
            occurred_at=config.now(),
            deal_id=deal_id,
            contact_id=contact_id,
        )
    )


def add_created_entry(conn: Connection, deal_id: int, stage: str) -> None:
    add_system_entry(conn, f"Deal created at {STAGE_LABELS[stage]}", deal_id=deal_id)


def apply_stage_change(
    conn: Connection,
    deal_id: int,
    new_stage: str,
    probability: int | None = None,
    close_date: date | None = None,
) -> None:
    """Move a deal to `new_stage` with R1 to R4. The board order is set apart, by `place_deal`.

    `probability` and `close_date` are what the same request gave, or None when it gave none.
    """
    deal = conn.execute(select(deals).where(deals.c.id == deal_id)).one()
    old_stage = deal.stage
    if new_stage == old_stage:
        if probability is not None:
            conn.execute(
                update(deals)
                .where(deals.c.id == deal_id)
                .values(probability=probability)
            )
        return

    values: dict = {
        "stage": new_stage,
        # R1: the request's probability, or the new stage's usual one.
        "probability": probability
        if probability is not None
        else USUAL_PROBABILITY[new_stage],
    }
    # R2: closing sets the close date to today unless the request set one.
    if close_date is not None:
        values["close_date"] = close_date
    elif new_stage in CLOSED_STAGES:
        values["close_date"] = config.today()
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))

    # R4
    add_system_entry(
        conn,
        f"Moved from {STAGE_LABELS[old_stage]} to {STAGE_LABELS[new_stage]}",
        deal_id=deal_id,
    )

    # R3
    if new_stage == "won" and deal.contact_id is not None:
        status = conn.execute(
            select(contacts.c.status).where(contacts.c.id == deal.contact_id)
        ).scalar_one()
        if status != "customer":
            conn.execute(
                update(contacts)
                .where(contacts.c.id == deal.contact_id)
                .values(status="customer")
            )
            add_system_entry(conn, "Became a customer", contact_id=deal.contact_id)


def reorder(column: list[int], deal_id: int, index: int) -> list[int]:
    """R7: the column's deal ids with `deal_id` taken out and put back at `index`."""
    rest = [other for other in column if other != deal_id]
    index = max(0, min(index, len(rest)))
    return rest[:index] + [deal_id] + rest[index:]


def _column(conn: Connection, stage: str) -> list[int]:
    return list(
        conn.execute(
            select(deals.c.id)
            .where(deals.c.stage == stage)
            .order_by(deals.c.position, deals.c.id)
        ).scalars()
    )


def renumber(conn: Connection, stage: str, order: list[int] | None = None) -> None:
    """Number a column's deals from 0 with no gaps, in `order` or their current order."""
    for position, deal_id in enumerate(
        order if order is not None else _column(conn, stage)
    ):
        conn.execute(
            update(deals)
            .where(deals.c.id == deal_id)
            .values(stage=stage, position=position)
        )


def place_deal(
    conn: Connection,
    deal_id: int,
    stage: str,
    index: int,
    from_stage: str | None = None,
) -> None:
    """R7 and R8: put a deal at `index` in `stage` and renumber that column from 0.

    When the deal came from another column, `from_stage` names it, and it's renumbered too.
    """
    order = reorder(_column(conn, stage), deal_id, index)
    renumber(conn, stage, order)
    if from_stage is not None and from_stage != stage:
        renumber(conn, from_stage)
