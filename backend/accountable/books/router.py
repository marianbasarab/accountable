"""The books' read-only routes (J21 to J24). Nothing here writes: entries are posted by the
routes of the areas that cause them, in their own transactions (J5).

Every figure comes from grouped queries over the lines joined to their entries, never one per
account or per month, so a reply takes a few reads however many entries there are (J24).
"""

from collections import defaultdict
from collections.abc import Sequence
from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import Connection, Row, Select, func, select

from accountable import api, db, months
from accountable.books import schemas
from accountable.books.accounts import CREDIT
from accountable.books.tables import accounts, journal_entries, journal_lines
from accountable.users import person, users

router = APIRouter(prefix="/books")

AccountCode = Annotated[str | None, Query(pattern=r"^[0-9]{4}$")]
"""An account's code, such as 1000. A code that isn't four digits is a 422, and one not in the chart a 404."""
Day = Annotated[date | None, Query()]
Source = Annotated[schemas.SourceType | None, Query()]

_LINKS = {"invoice": "/invoices/{}", "bill": "/bills/{}"}


def _balance(normal_side: str, debit_cents: int, credit_cents: int) -> int:
    """Debits less credits on a debit account, credits less debits on a credit one (J21)."""
    return credit_cents - debit_cents if normal_side == CREDIT else debit_cents - credit_cents


def _chart(conn: Connection, code: str | None) -> Sequence[Row]:
    query = select(accounts).order_by(accounts.c.code)
    rows = conn.execute(query.where(accounts.c.code == code) if code is not None else query).all()
    if code is not None and not rows:
        raise HTTPException(404, "Account not found")
    return rows


@router.get("/accounts")
def chart_of_accounts() -> list[schemas.Account]:
    with db.reading() as conn:
        rows = _chart(conn, None)
    return [schemas.Account.model_validate(row, from_attributes=True) for row in rows]


@router.get("/balances")
def balances(today: api.Today, on: Day = None, account: AccountCode = None) -> schemas.Balances:
    """Every account's debits, credits and balance on a date, counting every entry up to and including it."""
    day = on or today
    sums = (
        select(
            journal_lines.c.account_id,
            func.sum(journal_lines.c.debit_cents).label("debits"),
            func.sum(journal_lines.c.credit_cents).label("credits"),
        )
        .join(journal_entries, journal_entries.c.id == journal_lines.c.entry_id)
        .where(journal_entries.c.entry_date <= day)
        .group_by(journal_lines.c.account_id)
        .subquery()
    )
    query = (
        select(
            accounts, func.coalesce(sums.c.debits, 0).label("debits"), func.coalesce(sums.c.credits, 0).label("credits")
        )
        .outerjoin(sums, sums.c.account_id == accounts.c.id)
        .order_by(accounts.c.code)
    )
    with db.reading() as conn:
        rows = conn.execute(query.where(accounts.c.code == account) if account is not None else query).all()
    if account is not None and not rows:
        raise HTTPException(404, "Account not found")
    return schemas.Balances(
        on=day,
        accounts=[
            schemas.AccountBalance(
                code=row.code,
                name=row.name,
                type=row.type,
                normal_side=row.normal_side,
                debit_cents=row.debits,
                credit_cents=row.credits,
                balance_cents=_balance(row.normal_side, row.debits, row.credits),
            )
            for row in rows
        ],
    )


def _months_between(first: str, last: str) -> list[months.Month]:
    """Each month from the first to the last, across the turn of a year. Too many or backwards is a 422."""
    start, end = date.fromisoformat(f"{first}-01"), date.fromisoformat(f"{last}-01")
    count = (end.year - start.year) * 12 + end.month - start.month + 1
    if count < 1:
        raise api.FieldError({"to": "Choose a month on or after the first"})
    if count > schemas.MAX_MONTHS:
        raise api.FieldError({"to": f"Choose at most {schemas.MAX_MONTHS} months"})
    return months.last_months(end, count)


def _default_range(today: date, first: str | None, last: str | None) -> tuple[str, str]:
    """The last 12 months including this one when both are left out."""
    if last is None:
        last = months.month_key(today)
    if first is None:
        first = months.last_months(date.fromisoformat(f"{last}-01"))[0].key
    return first, last


def _monthly_sums(
    conn: Connection, first_day: date, last_day: date, code: str | None
) -> dict[str, dict[str, list[int]]]:
    """Debits and credits by month, then by account code, folded from one query grouped by account and day."""
    query = (
        select(
            accounts.c.code,
            journal_entries.c.entry_date,
            func.sum(journal_lines.c.debit_cents).label("debits"),
            func.sum(journal_lines.c.credit_cents).label("credits"),
        )
        .join(journal_lines, journal_lines.c.account_id == accounts.c.id)
        .join(journal_entries, journal_entries.c.id == journal_lines.c.entry_id)
        .where(journal_entries.c.entry_date >= first_day, journal_entries.c.entry_date <= last_day)
        .group_by(accounts.c.code, journal_entries.c.entry_date)
    )
    if code is not None:
        query = query.where(accounts.c.code == code)
    found: dict[str, dict[str, list[int]]] = defaultdict(lambda: defaultdict(lambda: [0, 0]))
    for row in conn.execute(query):
        sums = found[months.month_key(row.entry_date)][row.code]
        sums[0] += row.debits
        sums[1] += row.credits
    return found


@router.get("/monthly")
def monthly(
    today: api.Today,
    from_: Annotated[schemas.Month | None, Query(alias="from")] = None,
    to: schemas.Month | None = None,
    account: AccountCode = None,
) -> schemas.Monthly:
    """Each account's debits, credits and movement for each month, with zeros for a month with no entries (J22)."""
    first, last = _default_range(today, from_, to)
    shown = _months_between(first, last)
    with db.reading() as conn:
        chart = _chart(conn, account)
        found = _monthly_sums(conn, shown[0].first_day, shown[-1].last_day, account)
    return schemas.Monthly(
        from_month=first,
        to=last,
        months=[
            schemas.MonthTotals(month=month.key, accounts=_month_accounts(chart, found[month.key])) for month in shown
        ],
    )


def _month_accounts(chart: Sequence[Row], sums: dict[str, list[int]]) -> list[schemas.AccountMovement]:
    result = []
    for row in chart:
        debits, credits = sums.get(row.code, (0, 0))
        result.append(
            schemas.AccountMovement(
                code=row.code,
                debit_cents=debits,
                credit_cents=credits,
                movement_cents=_balance(row.normal_side, debits, credits),
            )
        )
    return result


def _entry_filters(
    query: Select,
    account: str | None,
    first: date | None,
    last: date | None,
    source_type: str | None,
    source_id: int | None,
) -> Select:
    if account is not None:
        touching = (
            select(journal_lines.c.entry_id)
            .join(accounts, accounts.c.id == journal_lines.c.account_id)
            .where(accounts.c.code == account)
        )
        query = query.where(journal_entries.c.id.in_(touching))
    if first is not None:
        query = query.where(journal_entries.c.entry_date >= first)
    if last is not None:
        query = query.where(journal_entries.c.entry_date <= last)
    if source_type is not None:
        query = query.where(journal_entries.c.source_type == source_type)
    if source_id is not None:
        query = query.where(journal_entries.c.source_id == source_id)
    return query


def _link(document_type: str | None, document_id: int | None) -> str | None:
    if document_type is None or document_id is None:
        return None
    return _LINKS[document_type].format(document_id)


@router.get("/entries")
def entries(
    account: AccountCode = None,
    from_: Annotated[Day, Query(alias="from")] = None,
    to: Day = None,
    source_type: Source = None,
    source_id: Annotated[int | None, Query(ge=1, le=api.MAX_ID)] = None,
    limit: Annotated[int, Query(ge=1, le=schemas.MAX_PAGE)] = 50,
    offset: api.PageOffset = 0,
) -> schemas.Entries:
    """Journal entries, newest first by date and then by when they were posted, in pages (J23)."""
    filters = (account, from_, to, source_type, source_id)
    page = _entry_filters(
        select(journal_entries, users.c.name.label("by_name"), users.c.email.label("by_email"))
        .outerjoin(users, users.c.id == journal_entries.c.created_by)
        .order_by(journal_entries.c.entry_date.desc(), journal_entries.c.created_at.desc(), journal_entries.c.id.desc())
        .limit(limit)
        .offset(offset),
        *filters,
    )
    total = _entry_filters(select(func.count()).select_from(journal_entries), *filters)
    with db.reading() as conn:
        count = conn.execute(total).scalar_one()
        rows = conn.execute(page).all()
        lines = _lines(conn, [row.id for row in rows])
    return schemas.Entries(
        count=count,
        entries=[
            schemas.Entry(
                id=row.id,
                date=row.entry_date,
                kind=row.kind,
                reverses_id=row.reverses_id,
                source_type=row.source_type,
                source_id=row.source_id,
                link=_link(row.document_type, row.document_id),
                created_by=person(row.created_by, row.by_name, row.by_email),
                created_at=row.created_at,
                lines=lines[row.id],
            )
            for row in rows
        ],
    )


def _lines(conn: Connection, entry_ids: Sequence[int]) -> dict[int, list[schemas.EntryLine]]:
    found: dict[int, list[schemas.EntryLine]] = {entry_id: [] for entry_id in entry_ids}
    if not entry_ids:
        return found
    rows = conn.execute(
        select(
            journal_lines.c.entry_id,
            accounts.c.code,
            accounts.c.name,
            journal_lines.c.debit_cents,
            journal_lines.c.credit_cents,
        )
        .join(accounts, accounts.c.id == journal_lines.c.account_id)
        .where(journal_lines.c.entry_id.in_(entry_ids))
        .order_by(journal_lines.c.id)
    )
    for row in rows:
        found[row.entry_id].append(
            schemas.EntryLine(code=row.code, name=row.name, debit_cents=row.debit_cents, credit_cents=row.credit_cents)
        )
    return found
