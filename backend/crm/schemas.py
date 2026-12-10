"""Pydantic models for every CRM request and response."""

from datetime import date, datetime
from typing import Annotated, ClassVar, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    EmailStr,
    Field,
    model_validator,
)

Stage = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]
OpenStage = Literal["new", "qualified", "proposal", "negotiation"]
ContactStatus = Literal["lead", "qualified", "customer"]
UserActivityType = Literal["note", "call", "email"]
ActivityType = Literal["note", "call", "email", "system"]


def _strip(value):
    return value.strip() if isinstance(value, str) else value


def _blank_to_none(value):
    value = _strip(value)
    return None if value == "" else value


def _required(value: str) -> str:
    if not value:
        raise ValueError("is required")
    return value


RequiredText = Annotated[str, BeforeValidator(_strip), AfterValidator(_required)]
OptionalText = Annotated[str | None, BeforeValidator(_blank_to_none)]
OptionalEmail = Annotated[EmailStr | None, BeforeValidator(_blank_to_none)]
MAX_VALUE = 1_000_000_000
Money = Annotated[
    int, Field(ge=0, le=MAX_VALUE, description="Whole US dollars, up to $1,000,000,000")
]
Probability = Annotated[int, Field(ge=0, le=100)]
PersonName = Annotated[
    str | None,
    Field(
        description="The person's name, or their email when they have no name; "
        "null for the sample data (AU8)"
    ),
]


class _Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class _Update(_Input):
    """A PATCH body: only the fields sent change, and required fields can't be cleared."""

    not_null: ClassVar[tuple[str, ...]] = ()

    @model_validator(mode="after")
    def _required_fields_not_cleared(self):
        for name in self.not_null:
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} can't be empty")
        return self


# Organizations


class OrganizationCreate(_Input):
    name: RequiredText
    website: OptionalText = None
    industry: OptionalText = None
    notes: OptionalText = None


class OrganizationUpdate(_Update):
    not_null: ClassVar[tuple[str, ...]] = ("name",)
    name: RequiredText | None = None
    website: OptionalText = None
    industry: OptionalText = None
    notes: OptionalText = None


class Organization(BaseModel):
    id: int
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    contact_count: int
    open_deal_count: int
    open_pipeline: int
    created_at: datetime
    updated_at: datetime
    created_by: PersonName
    updated_by: PersonName


# Contacts


class ContactCreate(_Input):
    name: RequiredText
    email: OptionalEmail = None
    phone: OptionalText = None
    job_title: OptionalText = None
    organization_id: int | None = None
    status: ContactStatus = "lead"


class ContactUpdate(_Update):
    not_null: ClassVar[tuple[str, ...]] = ("name", "status")
    name: RequiredText | None = None
    email: OptionalEmail = None
    phone: OptionalText = None
    job_title: OptionalText = None
    organization_id: int | None = None
    status: ContactStatus | None = None


class Contact(BaseModel):
    id: int
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    organization_id: int | None
    organization_name: str | None
    status: ContactStatus
    created_at: datetime
    updated_at: datetime
    created_by: PersonName
    updated_by: PersonName


# Deals


class DealCreate(_Input):
    name: RequiredText
    organization_id: int
    contact_id: int | None = None
    stage: Stage = "new"
    value: Money
    probability: Probability | None = Field(
        default=None, description="Defaults to the stage's usual probability"
    )
    close_date: date


class DealUpdate(_Update):
    not_null: ClassVar[tuple[str, ...]] = (
        "name",
        "organization_id",
        "stage",
        "value",
        "probability",
        "close_date",
    )
    name: RequiredText | None = None
    organization_id: int | None = None
    contact_id: int | None = None
    stage: Stage | None = None
    value: Money | None = None
    probability: Probability | None = None
    close_date: date | None = None


class DealMove(_Input):
    stage: Stage
    index: int = Field(
        ge=0, description="Where the deal is dropped in the column, from 0"
    )


class Deal(BaseModel):
    id: int
    name: str
    organization_id: int
    organization_name: str
    contact_id: int | None
    contact_name: str | None
    stage: Stage
    value: int
    probability: int
    expected_revenue: int
    close_date: date
    position: int
    is_late: bool
    days_late: int
    created_at: datetime
    updated_at: datetime
    created_by: PersonName
    updated_by: PersonName


class OrganizationDetail(Organization):
    contacts: list[Contact]
    deals: list[Deal]


class ContactDetail(Contact):
    deals: list[Deal]


# Activities and timelines


class ActivityCreate(_Input):
    type: UserActivityType
    description: RequiredText
    occurred_at: datetime | None = Field(default=None, description="Defaults to now")
    follow_up_date: date | None = None


class ActivityUpdate(_Update):
    not_null: ClassVar[tuple[str, ...]] = (
        "type",
        "description",
        "occurred_at",
        "follow_up_done",
    )
    type: UserActivityType | None = None
    description: RequiredText | None = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    follow_up_done: bool | None = None


class Activity(BaseModel):
    """A timeline entry, with the record it was logged on."""

    id: int
    type: ActivityType
    description: str
    occurred_at: datetime
    contact_id: int | None
    contact_name: str | None
    deal_id: int | None
    deal_name: str | None
    follow_up_date: date | None
    follow_up_done: bool
    is_overdue: bool
    created_at: datetime
    updated_at: datetime
    created_by: PersonName
    updated_by: PersonName


# Deletes


class DeletePreview(BaseModel):
    """What deleting a record would delete or unlink, for the confirmation (D1 to D4)."""

    name: str
    deals: int = Field(
        description="Deals deleted (organization) or left with no main contact (contact)"
    )
    activities: int = Field(description="Activities deleted")
    contacts: int = Field(
        description="Contacts left with no organization (organization only)"
    )


# Dashboard


class DashboardFigures(BaseModel):
    open_pipeline: int
    open_deal_count: int
    expected_revenue: int
    won_value: int
    won_count: int
    lost_count: int
    win_rate: int | None = Field(
        description="Percent, or null with no deals won or lost"
    )


class DashboardMonth(BaseModel):
    month: str = Field(description="YYYY-MM")
    won_value: int
    won_count: int


class DashboardStage(BaseModel):
    stage: OpenStage
    value: int
    count: int


class FunnelStep(BaseModel):
    stage: Literal["new", "qualified", "proposal", "negotiation", "won"]
    value: int
    share: int = Field(description="Percent of New's value that reached this stage")


class Dashboard(BaseModel):
    today: date
    figures: DashboardFigures
    months: list[DashboardMonth]
    stages: list[DashboardStage]
    funnel: list[FunnelStep]
    follow_ups: list[Activity]
    recent: list[Activity]
