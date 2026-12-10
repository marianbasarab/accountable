"""Activities: logging, editing and deleting them, and the timeline query the three timelines share."""

from datetime import datetime

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import ColumnElement, Connection, Select, delete, insert, select, update

from backend.core import config
from backend.core.auth import CurrentUser, User
from backend.core.db import Conn
from backend.crm import rules
from backend.crm.schemas import Activity, ActivityCreate, ActivityUpdate
from backend.crm.stamps import added, changed, with_authors
from backend.crm.tables import activities, contacts, deals

router = APIRouter(tags=["activities"])


def activity_select() -> Select:
    """Activities with the name of the record each was logged on, and who added and changed them."""
    columns, joined = with_authors(
        activities,
        activities.outerjoin(
            contacts, activities.c.contact_id == contacts.c.id
        ).outerjoin(deals, activities.c.deal_id == deals.c.id),
    )
    return select(
        *columns,
        contacts.c.name.label("contact_name"),
        deals.c.name.label("deal_name"),
    ).select_from(joined)


def newest_first(query: Select) -> Select:
    return query.order_by(activities.c.occurred_at.desc(), activities.c.id.desc())


def to_activity(row) -> Activity:
    values = row._mapping
    return Activity(
        **values,
        is_overdue=rules.is_overdue(
            values["follow_up_date"], values["follow_up_done"], config.today()
        ),
    )


def timeline(conn: Connection, condition: ColumnElement[bool]) -> list[Activity]:
    """The activities matching `condition`, newest first, each shown once (A3)."""
    rows = conn.execute(newest_first(activity_select().where(condition)))
    return [to_activity(row) for row in rows]


def get_activity(conn: Connection, activity_id: int) -> Activity:
    row = conn.execute(
        activity_select().where(activities.c.id == activity_id)
    ).one_or_none()
    if row is None:
        raise HTTPException(404, "Activity not found")
    return to_activity(row)


def _local(moment: datetime) -> datetime:
    """Times are stored without a zone, in the team's time zone (decision 5)."""
    if moment.tzinfo is not None:
        moment = moment.astimezone(config.timezone()).replace(tzinfo=None)
    return moment.replace(microsecond=0)


def log_activity(
    conn: Connection,
    body: ActivityCreate,
    user: User,
    *,
    contact_id: int | None = None,
    deal_id: int | None = None,
) -> Activity:
    """Log a note, call or email on one record, a contact or a deal (A1, R9), as `user`."""
    stamp = added(user)
    new_id = conn.execute(
        insert(activities)
        .values(
            type=body.type,
            description=body.description,
            occurred_at=_local(body.occurred_at)
            if body.occurred_at
            else stamp["created_at"],
            follow_up_date=body.follow_up_date,
            follow_up_done=False,
            contact_id=contact_id,
            deal_id=deal_id,
            **stamp,
        )
        .returning(activities.c.id)
    ).scalar_one()
    return get_activity(conn, new_id)


@router.patch("/activities/{activity_id}")
def edit_activity(
    activity_id: int, body: ActivityUpdate, conn: Conn, user: CurrentUser
) -> Activity:
    """Edit an activity, or tick its follow-up, as `user` (AU9)."""
    current = get_activity(conn, activity_id)
    values = body.model_dump(exclude_unset=True)
    if current.type == "system" and set(values) - {"follow_up_done"}:
        raise HTTPException(400, "System entries can't be edited")
    if "occurred_at" in values:
        values["occurred_at"] = _local(values["occurred_at"])
    # A follow-up removed or moved to a new date is no longer done, unless the request says otherwise.
    if (
        "follow_up_date" in values
        and values["follow_up_date"] != current.follow_up_date
    ):
        values.setdefault("follow_up_done", False)
    if values:
        conn.execute(
            update(activities)
            .where(activities.c.id == activity_id)
            .values(**values, **changed(user))
        )
    return get_activity(conn, activity_id)


@router.delete("/activities/{activity_id}", status_code=204)
def delete_activity(activity_id: int, conn: Conn) -> Response:
    current = get_activity(conn, activity_id)
    if current.type == "system":
        raise HTTPException(400, "System entries can't be deleted")
    conn.execute(delete(activities).where(activities.c.id == activity_id))
    return Response(status_code=204)
