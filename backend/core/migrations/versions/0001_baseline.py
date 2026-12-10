"""The four CRM tables as they were before sign-in: organizations, contacts, deals, activities.

Revision ID: 0001
Revises:
Create Date: 2026-12-10
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "organizations",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("website", sa.String),
        sa.Column("industry", sa.String),
        sa.Column("notes", sa.Text),
        *_timestamps(),
        sa.CheckConstraint("name != ''", name="organization_name_required"),
    )

    op.create_table(
        "contacts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("email", sa.String),
        sa.Column("phone", sa.String),
        sa.Column("job_title", sa.String),
        sa.Column(
            "organization_id",
            sa.Integer,
            sa.ForeignKey("organizations.id", ondelete="SET NULL"),
        ),
        sa.Column("status", sa.String, nullable=False),
        *_timestamps(),
        sa.CheckConstraint("name != ''", name="contact_name_required"),
        sa.CheckConstraint(
            "status IN ('lead', 'qualified', 'customer')", name="contact_status_valid"
        ),
    )
    op.create_index("ix_contacts_organization_id", "contacts", ["organization_id"])

    op.create_table(
        "deals",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String, nullable=False),
        sa.Column(
            "organization_id",
            sa.Integer,
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "contact_id",
            sa.Integer,
            sa.ForeignKey("contacts.id", ondelete="SET NULL"),
        ),
        sa.Column("stage", sa.String, nullable=False),
        sa.Column("value", sa.Integer, nullable=False),
        sa.Column("probability", sa.Integer, nullable=False),
        sa.Column("close_date", sa.Date, nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        *_timestamps(),
        sa.CheckConstraint("name != ''", name="deal_name_required"),
        sa.CheckConstraint(
            "stage IN ('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')",
            name="deal_stage_valid",
        ),
        sa.CheckConstraint("value >= 0", name="deal_value_not_negative"),
        sa.CheckConstraint(
            "probability >= 0 AND probability <= 100", name="deal_probability_range"
        ),
    )
    op.create_index("ix_deals_organization_id", "deals", ["organization_id"])
    op.create_index("ix_deals_contact_id", "deals", ["contact_id"])
    op.create_index("ix_deals_stage_position", "deals", ["stage", "position"])

    op.create_table(
        "activities",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("type", sa.String, nullable=False),
        sa.Column("description", sa.Text, nullable=False),
        sa.Column("occurred_at", sa.DateTime, nullable=False),
        sa.Column(
            "contact_id",
            sa.Integer,
            sa.ForeignKey("contacts.id", ondelete="CASCADE"),
        ),
        sa.Column(
            "deal_id",
            sa.Integer,
            sa.ForeignKey("deals.id", ondelete="CASCADE"),
        ),
        sa.Column("follow_up_date", sa.Date),
        sa.Column("follow_up_done", sa.Boolean, nullable=False),
        *_timestamps(),
        sa.CheckConstraint("description != ''", name="activity_description_required"),
        sa.CheckConstraint(
            "type IN ('note', 'call', 'email', 'system')", name="activity_type_valid"
        ),
        # R9: logged on exactly one record, a contact or a deal.
        sa.CheckConstraint(
            "(contact_id IS NOT NULL AND deal_id IS NULL)"
            " OR (contact_id IS NULL AND deal_id IS NOT NULL)",
            name="activity_on_one_record",
        ),
        # System entries never carry a follow-up.
        sa.CheckConstraint(
            "type != 'system' OR follow_up_date IS NULL",
            name="activity_system_no_follow_up",
        ),
    )
    op.create_index("ix_activities_occurred_at", "activities", ["occurred_at"])
    op.create_index("ix_activities_contact_id", "activities", ["contact_id"])
    op.create_index("ix_activities_deal_id", "activities", ["deal_id"])
    op.create_index("ix_activities_follow_up_date", "activities", ["follow_up_date"])


def downgrade() -> None:
    op.drop_table("activities")
    op.drop_table("deals")
    op.drop_table("contacts")
    op.drop_table("organizations")
