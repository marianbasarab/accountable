"""The books' replies (J21 to J24) and the messages for their query fields."""

import re
from datetime import date
from typing import Annotated, Literal

from fastapi import Query
from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from accountable.api import CentsSum, UtcTime
from accountable.users import Person

DATE_MESSAGE = "Enter a date as year, month and day"
MONTH_MESSAGE = "Enter a month as year and month, such as 2026-12"
LIMIT_MESSAGE = "Enter a number from 1 to 200"
ACCOUNT_MESSAGE = "Enter an account's code, such as 1000"
FIELD_MESSAGES = {
    "on": DATE_MESSAGE,
    "from": DATE_MESSAGE,
    "to": DATE_MESSAGE,
    "month": MONTH_MESSAGE,
    "limit": LIMIT_MESSAGE,
    "account": ACCOUNT_MESSAGE,
}

MONTH = re.compile(r"[0-9]{4}-(0[1-9]|1[0-2])")
MAX_PAGE = 200
MAX_MONTHS = 120
MIN_YEAR = 1900


def _month(value: str) -> str:
    # Years before 1900 aren't books, and the calendar's earliest ones can't be built into a date and its key.
    if not MONTH.fullmatch(value) or int(value[:4]) < MIN_YEAR:
        raise ValueError(MONTH_MESSAGE)
    return value


Month = Annotated[str, Query(), AfterValidator(_month)]
"""Such as 2026-12. Anything else is a 422."""

SourceType = Literal["invoice", "payment", "bill", "opening_balance"]


class Account(BaseModel):
    code: str
    name: str
    type: str
    normal_side: str


class AccountBalance(Account):
    debit_cents: CentsSum
    credit_cents: CentsSum
    balance_cents: CentsSum
    """Debits less credits for a debit account, credits less debits for a credit one (J21)."""


class Balances(BaseModel):
    on: date
    accounts: list[AccountBalance]


class AccountMovement(BaseModel):
    code: str
    debit_cents: CentsSum
    credit_cents: CentsSum
    movement_cents: CentsSum


class MonthTotals(BaseModel):
    month: str
    accounts: list[AccountMovement]


class Monthly(BaseModel):
    """ "from" is a Python keyword, so it's named from_month here and sent as "from"."""

    model_config = ConfigDict(populate_by_name=True)

    from_month: str = Field(alias="from")
    to: str
    months: list[MonthTotals]


class EntryLine(BaseModel):
    code: str
    name: str
    debit_cents: CentsSum
    credit_cents: CentsSum


class Entry(BaseModel):
    id: int
    date: date
    kind: str
    reverses_id: int | None
    source_type: str
    source_id: int | None
    link: str | None
    """The page of the invoice or bill it came from, such as /invoices/7, or None for the opening balance (J23)."""
    created_by: Person | None
    created_at: UtcTime
    lines: list[EntryLine]


class Entries(BaseModel):
    count: int
    entries: list[Entry]
