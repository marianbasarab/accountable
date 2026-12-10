"""Organizations: list with counts, add, get, edit, timeline, delete."""

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import Connection, Select, delete, func, insert, or_, select, update

from backend.core.auth import CurrentUser
from backend.core.db import Conn
from backend.crm import rules
from backend.crm.activities import timeline
from backend.crm.contacts import contact_select, to_contact
from backend.crm.deals import deal_select, to_deal
from backend.crm.schemas import (
    Activity,
    DeletePreview,
    Organization,
    OrganizationCreate,
    OrganizationDetail,
    OrganizationUpdate,
)
from backend.crm.stamps import added, changed, with_authors
from backend.crm.tables import activities, contacts, deals, organizations

router = APIRouter(tags=["organizations"])


def organization_select() -> Select:
    """Organizations with their contact count, open deal count and open pipeline value (O1)."""
    contact_counts = (
        select(contacts.c.organization_id, func.count().label("n"))
        .group_by(contacts.c.organization_id)
        .subquery()
    )
    open_deals = (
        select(
            deals.c.organization_id,
            func.count().label("n"),
            func.sum(deals.c.value).label("value"),
        )
        .where(deals.c.stage.in_(rules.OPEN_STAGES))
        .group_by(deals.c.organization_id)
        .subquery()
    )
    columns, joined = with_authors(
        organizations,
        organizations.outerjoin(
            contact_counts, contact_counts.c.organization_id == organizations.c.id
        ).outerjoin(open_deals, open_deals.c.organization_id == organizations.c.id),
    )
    return (
        select(
            *columns,
            func.coalesce(contact_counts.c.n, 0).label("contact_count"),
            func.coalesce(open_deals.c.n, 0).label("open_deal_count"),
            func.coalesce(open_deals.c.value, 0).label("open_pipeline"),
        )
        .select_from(joined)
        .order_by(organizations.c.name, organizations.c.id)
    )


def get_organization(conn: Connection, organization_id: int) -> Organization:
    row = conn.execute(
        organization_select().where(organizations.c.id == organization_id)
    ).one_or_none()
    if row is None:
        raise HTTPException(404, "Organization not found")
    return Organization(**row._mapping)


@router.get("/organizations")
def list_organizations(conn: Conn) -> list[Organization]:
    return [Organization(**row._mapping) for row in conn.execute(organization_select())]


@router.post("/organizations", status_code=201)
def add_organization(
    body: OrganizationCreate, conn: Conn, user: CurrentUser
) -> Organization:
    new_id = conn.execute(
        insert(organizations)
        .values(**body.model_dump(), **added(user))
        .returning(organizations.c.id)
    ).scalar_one()
    return get_organization(conn, new_id)


@router.get("/organizations/{organization_id}")
def read_organization(organization_id: int, conn: Conn) -> OrganizationDetail:
    organization = get_organization(conn, organization_id)
    its_contacts = conn.execute(
        contact_select().where(contacts.c.organization_id == organization_id)
    )
    its_deals = conn.execute(
        deal_select().where(deals.c.organization_id == organization_id)
    )
    return OrganizationDetail(
        **organization.model_dump(),
        contacts=[to_contact(row) for row in its_contacts],
        deals=[to_deal(row) for row in its_deals],
    )


@router.patch("/organizations/{organization_id}")
def edit_organization(
    organization_id: int, body: OrganizationUpdate, conn: Conn, user: CurrentUser
) -> Organization:
    get_organization(conn, organization_id)
    values = body.model_dump(exclude_unset=True)
    if values:
        conn.execute(
            update(organizations)
            .where(organizations.c.id == organization_id)
            .values(**values, **changed(user))
        )
    return get_organization(conn, organization_id)


@router.get("/organizations/{organization_id}/timeline")
def organization_timeline(organization_id: int, conn: Conn) -> list[Activity]:
    """R11: logged on its contacts, plus logged on its deals, each once."""
    get_organization(conn, organization_id)
    its_contacts = select(contacts.c.id).where(
        contacts.c.organization_id == organization_id
    )
    its_deals = select(deals.c.id).where(deals.c.organization_id == organization_id)
    return timeline(
        conn,
        or_(
            activities.c.contact_id.in_(its_contacts),
            activities.c.deal_id.in_(its_deals),
        ),
    )


@router.get("/organizations/{organization_id}/delete-preview")
def organization_delete_preview(organization_id: int, conn: Conn) -> DeletePreview:
    organization = get_organization(conn, organization_id)
    its_deals = select(deals.c.id).where(deals.c.organization_id == organization_id)
    deal_count = conn.execute(
        select(func.count()).select_from(its_deals.subquery())
    ).scalar_one()
    activity_count = conn.execute(
        select(func.count())
        .select_from(activities)
        .where(activities.c.deal_id.in_(its_deals))
    ).scalar_one()
    return DeletePreview(
        name=organization.name,
        deals=deal_count,
        activities=activity_count,
        contacts=organization.contact_count,
    )


@router.delete("/organizations/{organization_id}", status_code=204)
def delete_organization(
    organization_id: int, conn: Conn, user: CurrentUser
) -> Response:
    """D1: its deals and their activities go; its contacts stay, with no organization.

    Losing their organization is a change to those contacts by the person deleting (AU9).
    """
    get_organization(conn, organization_id)
    its_deals = select(deals.c.id).where(deals.c.organization_id == organization_id)
    stages = set(
        conn.execute(
            select(deals.c.stage).where(deals.c.organization_id == organization_id)
        ).scalars()
    )
    conn.execute(delete(activities).where(activities.c.deal_id.in_(its_deals)))
    conn.execute(delete(deals).where(deals.c.organization_id == organization_id))
    conn.execute(
        update(contacts)
        .where(contacts.c.organization_id == organization_id)
        .values(organization_id=None, **changed(user))
    )
    conn.execute(delete(organizations).where(organizations.c.id == organization_id))
    for stage in stages:
        rules.renumber(conn, stage)
    return Response(status_code=204)
