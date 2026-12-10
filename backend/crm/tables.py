"""The CRM's four tables, on the shared metadata."""

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    and_,
    column,
    or_,
)

from backend.core import config
from backend.core.db import metadata

STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
CONTACT_STATUSES = ("lead", "qualified", "customer")
ACTIVITY_TYPES = ("note", "call", "email", "system")


def _stamps(table: str) -> list[Column]:
    """When the record was added and last changed, and by whom (AU8).

    `updated_at` has no `onupdate`: only the changes AU9 lists move it, through `stamps.py`,
    so renumbering a column on the board leaves the other deals as they were (decision 17).
    The defaults are for rows written without a person, such as the tests' builders.
    """
    return [
        Column("created_at", DateTime, nullable=False, default=config.now),
        Column("updated_at", DateTime, nullable=False, default=config.now),
        *(
            Column(
                name,
                Text,
                ForeignKey("users.id", name=f"fk_{table}_{name}_users"),
                index=True,
            )
            for name in ("created_by", "updated_by")
        ),
    ]


organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("website", String),
    Column("industry", String),
    Column("notes", Text),
    *_stamps("organizations"),
    CheckConstraint(column("name") != "", name="organization_name_required"),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("email", String),
    Column("phone", String),
    Column("job_title", String),
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="SET NULL"),
        index=True,
    ),
    Column("status", String, nullable=False, default="lead"),
    *_stamps("contacts"),
    CheckConstraint(column("name") != "", name="contact_name_required"),
    CheckConstraint(
        column("status").in_(CONTACT_STATUSES), name="contact_status_valid"
    ),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    ),
    Column(
        "contact_id",
        Integer,
        ForeignKey("contacts.id", ondelete="SET NULL"),
        index=True,
    ),
    Column("stage", String, nullable=False, default="new"),
    Column("value", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date, nullable=False),
    Column("position", Integer, nullable=False, default=0),
    *_stamps("deals"),
    CheckConstraint(column("name") != "", name="deal_name_required"),
    CheckConstraint(column("stage").in_(STAGES), name="deal_stage_valid"),
    CheckConstraint(column("value") >= 0, name="deal_value_not_negative"),
    CheckConstraint(
        and_(column("probability") >= 0, column("probability") <= 100),
        name="deal_probability_range",
    ),
    Index("ix_deals_stage_position", "stage", "position"),
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("type", String, nullable=False),
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False, index=True),
    Column(
        "contact_id", Integer, ForeignKey("contacts.id", ondelete="CASCADE"), index=True
    ),
    Column("deal_id", Integer, ForeignKey("deals.id", ondelete="CASCADE"), index=True),
    Column("follow_up_date", Date, index=True),
    Column("follow_up_done", Boolean, nullable=False, default=False),
    *_stamps("activities"),
    CheckConstraint(column("description") != "", name="activity_description_required"),
    CheckConstraint(column("type").in_(ACTIVITY_TYPES), name="activity_type_valid"),
    # R9: logged on exactly one record, a contact or a deal.
    CheckConstraint(
        or_(
            and_(column("contact_id").is_not(None), column("deal_id").is_(None)),
            and_(column("contact_id").is_(None), column("deal_id").is_not(None)),
        ),
        name="activity_on_one_record",
    ),
    # System entries never carry a follow-up.
    CheckConstraint(
        or_(column("type") != "system", column("follow_up_date").is_(None)),
        name="activity_system_no_follow_up",
    ),
)
