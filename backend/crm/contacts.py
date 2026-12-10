"""Contacts: list, add, get, edit, timeline, log activity, delete."""

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import Connection, Select, delete, func, insert, or_, select, update

from backend.core.auth import CurrentUser
from backend.core.db import Conn
from backend.crm.activities import log_activity, timeline
from backend.crm.deals import deal_select, to_deal
from backend.crm.schemas import (
    Activity,
    ActivityCreate,
    Contact,
    ContactCreate,
    ContactDetail,
    ContactStatus,
    ContactUpdate,
    DeletePreview,
)
from backend.crm.stamps import added, changed, with_authors
from backend.crm.tables import activities, contacts, deals, organizations

router = APIRouter(tags=["contacts"])


def contact_select() -> Select:
    """Contacts with their organization's name, and who added and changed them."""
    columns, joined = with_authors(
        contacts,
        contacts.outerjoin(
            organizations, contacts.c.organization_id == organizations.c.id
        ),
    )
    return (
        select(*columns, organizations.c.name.label("organization_name"))
        .select_from(joined)
        .order_by(contacts.c.name, contacts.c.id)
    )


def to_contact(row) -> Contact:
    return Contact(**row._mapping)


def get_contact(conn: Connection, contact_id: int) -> Contact:
    row = conn.execute(
        contact_select().where(contacts.c.id == contact_id)
    ).one_or_none()
    if row is None:
        raise HTTPException(404, "Contact not found")
    return to_contact(row)


def check_organization(conn: Connection, organization_id: int | None) -> None:
    if organization_id is None:
        return
    found = conn.execute(
        select(organizations.c.id).where(organizations.c.id == organization_id)
    ).first()
    if found is None:
        raise HTTPException(422, "Organization not found")


@router.get("/contacts")
def list_contacts(conn: Conn, status: ContactStatus | None = None) -> list[Contact]:
    query = contact_select()
    if status is not None:
        query = query.where(contacts.c.status == status)
    return [to_contact(row) for row in conn.execute(query)]


@router.post("/contacts", status_code=201)
def add_contact(body: ContactCreate, conn: Conn, user: CurrentUser) -> Contact:
    check_organization(conn, body.organization_id)
    new_id = conn.execute(
        insert(contacts)
        .values(**body.model_dump(), **added(user))
        .returning(contacts.c.id)
    ).scalar_one()
    return get_contact(conn, new_id)


@router.get("/contacts/{contact_id}")
def read_contact(contact_id: int, conn: Conn) -> ContactDetail:
    contact = get_contact(conn, contact_id)
    their_deals = [
        to_deal(row)
        for row in conn.execute(deal_select().where(deals.c.contact_id == contact_id))
    ]
    return ContactDetail(**contact.model_dump(), deals=their_deals)


@router.patch("/contacts/{contact_id}")
def edit_contact(
    contact_id: int, body: ContactUpdate, conn: Conn, user: CurrentUser
) -> Contact:
    get_contact(conn, contact_id)
    values = body.model_dump(exclude_unset=True)
    check_organization(conn, values.get("organization_id"))
    if values:
        conn.execute(
            update(contacts)
            .where(contacts.c.id == contact_id)
            .values(**values, **changed(user))
        )
    return get_contact(conn, contact_id)


@router.get("/contacts/{contact_id}/timeline")
def contact_timeline(contact_id: int, conn: Conn) -> list[Activity]:
    """R10: logged on them, plus logged on the deals where they're the main contact now."""
    get_contact(conn, contact_id)
    their_deals = select(deals.c.id).where(deals.c.contact_id == contact_id)
    return timeline(
        conn,
        or_(
            activities.c.contact_id == contact_id, activities.c.deal_id.in_(their_deals)
        ),
    )


@router.post("/contacts/{contact_id}/activities", status_code=201)
def log_contact_activity(
    contact_id: int, body: ActivityCreate, conn: Conn, user: CurrentUser
) -> Activity:
    get_contact(conn, contact_id)
    return log_activity(conn, body, user, contact_id=contact_id)


@router.get("/contacts/{contact_id}/delete-preview")
def contact_delete_preview(contact_id: int, conn: Conn) -> DeletePreview:
    contact = get_contact(conn, contact_id)
    activity_count = conn.execute(
        select(func.count())
        .select_from(activities)
        .where(activities.c.contact_id == contact_id)
    ).scalar_one()
    deal_count = conn.execute(
        select(func.count()).select_from(deals).where(deals.c.contact_id == contact_id)
    ).scalar_one()
    return DeletePreview(
        name=contact.name, deals=deal_count, activities=activity_count, contacts=0
    )


@router.delete("/contacts/{contact_id}", status_code=204)
def delete_contact(contact_id: int, conn: Conn, user: CurrentUser) -> Response:
    """D2: the contact and their activities; their deals stay, with no main contact.

    Losing their main contact is a change to those deals by the person deleting (AU9).
    """
    get_contact(conn, contact_id)
    conn.execute(delete(activities).where(activities.c.contact_id == contact_id))
    conn.execute(
        update(deals)
        .where(deals.c.contact_id == contact_id)
        .values(contact_id=None, **changed(user))
    )
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))
    return Response(status_code=204)
