"""Deals: list, add, get, edit, move on the board, timeline, log activity, delete."""

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import Connection, Select, case, delete, func, insert, select, update

from backend.core import config
from backend.core.db import get_conn
from backend.crm import rules
from backend.crm.activities import log_activity, timeline
from backend.crm.schemas import Activity, ActivityCreate, Deal, DealCreate, DealMove, DealUpdate, DeletePreview
from backend.crm.tables import activities, contacts, deals, organizations

router = APIRouter(tags=["deals"])

STAGE_ORDER = case({stage: index for index, stage in enumerate(rules.STAGES)}, value=deals.c.stage)


def deal_select() -> Select:
    """Deals with their organization's and main contact's names."""
    return (
        select(
            deals,
            organizations.c.name.label("organization_name"),
            contacts.c.name.label("contact_name"),
        )
        .select_from(
            deals.join(organizations, deals.c.organization_id == organizations.c.id).outerjoin(
                contacts, deals.c.contact_id == contacts.c.id
            )
        )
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


def check_links(conn: Connection, organization_id: int | None, contact_id: int | None) -> None:
    """Refuse a deal that points at an organization or contact that doesn't exist."""
    if organization_id is not None:
        found = conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id)).first()
        if found is None:
            raise HTTPException(422, "Organization not found")
    if contact_id is not None:
        found = conn.execute(select(contacts.c.id).where(contacts.c.id == contact_id)).first()
        if found is None:
            raise HTTPException(422, "Contact not found")


@router.get("/deals")
def list_deals(conn: Connection = Depends(get_conn)) -> list[Deal]:
    return [to_deal(row) for row in conn.execute(deal_select())]


@router.post("/deals", status_code=201)
def add_deal(body: DealCreate, conn: Connection = Depends(get_conn)) -> Deal:
    check_links(conn, body.organization_id, body.contact_id)
    probability = body.probability if body.probability is not None else rules.USUAL_PROBABILITY[body.stage]
    new_id = conn.execute(
        insert(deals).values(**body.model_dump(exclude={"probability"}), probability=probability, position=0)
    ).inserted_primary_key[0]
    rules.place_deal(conn, new_id, body.stage, 0)  # R8
    rules.add_created_entry(conn, new_id, body.stage)  # A5
    return get_deal(conn, new_id)


@router.get("/deals/{deal_id}")
def read_deal(deal_id: int, conn: Connection = Depends(get_conn)) -> Deal:
    return get_deal(conn, deal_id)


@router.patch("/deals/{deal_id}")
def edit_deal(deal_id: int, body: DealUpdate, conn: Connection = Depends(get_conn)) -> Deal:
    current = get_deal(conn, deal_id)
    values = body.model_dump(exclude_unset=True)
    check_links(conn, values.get("organization_id"), values.get("contact_id"))
    stage = values.pop("stage", current.stage)

    if stage == current.stage:
        if values:
            conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
        return get_deal(conn, deal_id)

    # A stage change goes through the rules (R1 to R4) and to the top of its new column (R8).
    probability = values.pop("probability", None)
    close_date = values.pop("close_date", None)
    if close_date == current.close_date:
        close_date = None  # the form sent the date it already had: not a new date (R2)
    if values:
        conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
    rules.apply_stage_change(conn, deal_id, stage, probability=probability, close_date=close_date)
    rules.place_deal(conn, deal_id, stage, 0, from_stage=current.stage)
    return get_deal(conn, deal_id)


@router.post("/deals/{deal_id}/move")
def move_deal(deal_id: int, body: DealMove, conn: Connection = Depends(get_conn)) -> Deal:
    """Move a deal on the board to a stage and an index in its column (P3, R1 to R4, R7)."""
    current = get_deal(conn, deal_id)
    rules.apply_stage_change(conn, deal_id, body.stage)
    rules.place_deal(conn, deal_id, body.stage, body.index, from_stage=current.stage)
    return get_deal(conn, deal_id)


@router.get("/deals/{deal_id}/timeline")
def deal_timeline(deal_id: int, conn: Connection = Depends(get_conn)) -> list[Activity]:
    get_deal(conn, deal_id)
    return timeline(conn, activities.c.deal_id == deal_id)


@router.post("/deals/{deal_id}/activities", status_code=201)
def log_deal_activity(deal_id: int, body: ActivityCreate, conn: Connection = Depends(get_conn)) -> Activity:
    get_deal(conn, deal_id)
    return log_activity(conn, body, deal_id=deal_id)


@router.get("/deals/{deal_id}/delete-preview")
def deal_delete_preview(deal_id: int, conn: Connection = Depends(get_conn)) -> DeletePreview:
    deal = get_deal(conn, deal_id)
    activity_count = conn.execute(
        select(func.count()).select_from(activities).where(activities.c.deal_id == deal_id)
    ).scalar_one()
    return DeletePreview(name=deal.name, deals=0, activities=activity_count, contacts=0)


@router.delete("/deals/{deal_id}", status_code=204)
def delete_deal(deal_id: int, conn: Connection = Depends(get_conn)) -> Response:
    """D3: the deal and the activities logged on it."""
    deal = get_deal(conn, deal_id)
    conn.execute(delete(activities).where(activities.c.deal_id == deal_id))
    conn.execute(delete(deals).where(deals.c.id == deal_id))
    rules.renumber(conn, deal.stage)
    return Response(status_code=204)
