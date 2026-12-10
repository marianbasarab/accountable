"""Deals: list, add, get, edit, move on the board, timeline, log activity, delete."""

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import Connection, Select, case, delete, func, insert, select, update

from backend.core import config
from backend.core.auth import CurrentUser
from backend.core.db import Conn
from backend.crm import rules
from backend.crm.activities import log_activity, timeline
from backend.crm.schemas import (
    Activity,
    ActivityCreate,
    Deal,
    DealCreate,
    DealMove,
    DealUpdate,
    DeletePreview,
)
from backend.crm.stamps import added, changed, with_authors
from backend.crm.tables import activities, contacts, deals, organizations

router = APIRouter(tags=["deals"])

STAGE_ORDER = case(
    {stage: index for index, stage in enumerate(rules.STAGES)}, value=deals.c.stage
)


def deal_select() -> Select:
    """Deals with their organization's and main contact's names, and who added and changed them."""
    columns, joined = with_authors(
        deals,
        deals.join(
            organizations, deals.c.organization_id == organizations.c.id
        ).outerjoin(contacts, deals.c.contact_id == contacts.c.id),
    )
    return (
        select(
            *columns,
            organizations.c.name.label("organization_name"),
            contacts.c.name.label("contact_name"),
        )
        .select_from(joined)
        .order_by(STAGE_ORDER, deals.c.position, deals.c.id)
    )


def to_deal(row) -> Deal:
    values = row._mapping
    today = config.today()
    late = rules.is_late(values["stage"], values["close_date"], today)
    return Deal(
        **values,
        expected_revenue=rules.expected_revenue(values["value"], values["probability"]),
        is_late=late,
        days_late=(today - values["close_date"]).days if late else 0,
    )


def get_deal(conn: Connection, deal_id: int) -> Deal:
    row = conn.execute(deal_select().where(deals.c.id == deal_id)).one_or_none()
    if row is None:
        raise HTTPException(404, "Deal not found")
    return to_deal(row)


def check_links(
    conn: Connection, organization_id: int | None, contact_id: int | None
) -> None:
    """Refuse a deal that points at an organization or contact that doesn't exist."""
    if organization_id is not None:
        found = conn.execute(
            select(organizations.c.id).where(organizations.c.id == organization_id)
        ).first()
        if found is None:
            raise HTTPException(422, "Organization not found")
    if contact_id is not None:
        found = conn.execute(
            select(contacts.c.id).where(contacts.c.id == contact_id)
        ).first()
        if found is None:
            raise HTTPException(422, "Contact not found")


@router.get("/deals")
def list_deals(conn: Conn) -> list[Deal]:
    return [to_deal(row) for row in conn.execute(deal_select())]


@router.post("/deals", status_code=201)
def add_deal(body: DealCreate, conn: Conn, user: CurrentUser) -> Deal:
    check_links(conn, body.organization_id, body.contact_id)
    probability = (
        body.probability
        if body.probability is not None
        else rules.USUAL_PROBABILITY[body.stage]
    )
    new_id = conn.execute(
        insert(deals)
        .values(
            **body.model_dump(exclude={"probability"}),
            probability=probability,
            position=0,
            **added(user),
        )
        .returning(deals.c.id)
    ).scalar_one()
    rules.place_deal(conn, new_id, body.stage, 0)  # R8
    rules.add_created_entry(conn, new_id, body.stage, user)  # A5
    return get_deal(conn, new_id)


@router.get("/deals/{deal_id}")
def read_deal(deal_id: int, conn: Conn) -> Deal:
    return get_deal(conn, deal_id)


@router.patch("/deals/{deal_id}")
def edit_deal(deal_id: int, body: DealUpdate, conn: Conn, user: CurrentUser) -> Deal:
    current = get_deal(conn, deal_id)
    values = body.model_dump(exclude_unset=True)
    check_links(conn, values.get("organization_id"), values.get("contact_id"))
    stage = values.pop("stage", current.stage)

    if stage == current.stage:
        if values:
            conn.execute(
                update(deals)
                .where(deals.c.id == deal_id)
                .values(**values, **changed(user))
            )
        return get_deal(conn, deal_id)

    # A stage change goes through the rules (R1 to R4) and to the top of its new column (R8).
    probability = values.pop("probability", None)
    close_date = values.pop(
        "close_date", None
    )  # R2: a date sent in the same request is kept
    if values:
        conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
    rules.apply_stage_change(
        conn, deal_id, stage, user, probability=probability, close_date=close_date
    )
    rules.place_deal(conn, deal_id, stage, 0, from_stage=current.stage)
    return get_deal(conn, deal_id)


@router.post("/deals/{deal_id}/move")
def move_deal(deal_id: int, body: DealMove, conn: Conn, user: CurrentUser) -> Deal:
    """Move a deal on the board to a stage and an index in its column (P3, R1 to R4, R7).

    The moved deal is changed by the person even within its column; the others aren't (AU9).
    """
    current = get_deal(conn, deal_id)
    rules.apply_stage_change(conn, deal_id, body.stage, user)
    rules.place_deal(conn, deal_id, body.stage, body.index, from_stage=current.stage)
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**changed(user)))
    return get_deal(conn, deal_id)


@router.get("/deals/{deal_id}/timeline")
def deal_timeline(deal_id: int, conn: Conn) -> list[Activity]:
    get_deal(conn, deal_id)
    return timeline(conn, activities.c.deal_id == deal_id)


@router.post("/deals/{deal_id}/activities", status_code=201)
def log_deal_activity(
    deal_id: int, body: ActivityCreate, conn: Conn, user: CurrentUser
) -> Activity:
    get_deal(conn, deal_id)
    return log_activity(conn, body, user, deal_id=deal_id)


@router.get("/deals/{deal_id}/delete-preview")
def deal_delete_preview(deal_id: int, conn: Conn) -> DeletePreview:
    deal = get_deal(conn, deal_id)
    activity_count = conn.execute(
        select(func.count())
        .select_from(activities)
        .where(activities.c.deal_id == deal_id)
    ).scalar_one()
    return DeletePreview(name=deal.name, deals=0, activities=activity_count, contacts=0)


@router.delete("/deals/{deal_id}", status_code=204)
def delete_deal(deal_id: int, conn: Conn) -> Response:
    """D3: the deal and the activities logged on it."""
    deal = get_deal(conn, deal_id)
    conn.execute(delete(activities).where(activities.c.deal_id == deal_id))
    conn.execute(delete(deals).where(deals.c.id == deal_id))
    rules.renumber(conn, deal.stage)
    return Response(status_code=204)
