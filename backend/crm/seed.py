"""Builds the sample data: the same records every time for a given day, dated relative to today.

Run as `uv run python -m backend.crm.seed` (or `npm run seed`) to reset the database. No one
added the sample data, so its records have no `created_by` or `updated_by` (AU8).
"""

import argparse
import calendar
import random
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import TypedDict

from sqlalchemy import Connection, Engine, Table, func, insert, select

from backend.core import config
from backend.core.db import make_engine
from backend.core.migrate import reset_schema
from backend.crm import seed_data
from backend.crm.rules import STAGE_LABELS, USUAL_PROBABILITY, is_open
from backend.crm.tables import activities, contacts, deals, organizations

RECORD_TABLES = (organizations, contacts, deals, activities)
SEED = 2026
STAGE_COUNTS = {
    "new": 7,
    "qualified": 7,
    "proposal": 6,
    "negotiation": 5,
    "won": 17,
    "lost": 8,
}
STATUS_COUNTS = {"customer": 20, "qualified": 15}  # the rest are leads
CONTACT_COUNT = 60
CONTACTS_WITHOUT_ORGANIZATION = 6
LATE_DEALS = 5
USER_ACTIVITIES = 150
PREVIOUS_STAGE = {
    "qualified": "new",
    "proposal": "qualified",
    "negotiation": "proposal",
}
A_YEAR = timedelta(days=365)


class OrganizationRow(TypedDict):
    id: int
    name: str
    industry: str
    website: str
    notes: str | None
    created_at: datetime
    updated_at: datetime


class ContactRow(TypedDict):
    id: int
    name: str
    email: str
    phone: str
    job_title: str
    organization_id: int | None
    status: str
    created_at: datetime
    updated_at: datetime


class DealRow(TypedDict):
    id: int
    name: str
    organization_id: int
    contact_id: int | None
    stage: str
    value: int
    probability: int
    close_date: date
    position: int
    created_at: datetime
    updated_at: datetime


class ActivityDraft(TypedDict):
    """An activity before it has its id: ids follow the order of `occurred_at`."""

    type: str
    description: str
    occurred_at: datetime
    deal_id: int | None
    contact_id: int | None
    follow_up_date: date | None
    follow_up_done: bool
    created_at: datetime
    updated_at: datetime


class ActivityRow(ActivityDraft):
    id: int


class SampleData(TypedDict):
    organizations: list[OrganizationRow]
    contacts: list[ContactRow]
    deals: list[DealRow]
    activities: list[ActivityRow]


def _months_ago(today: date, months: int) -> tuple[int, int]:
    total = today.year * 12 + today.month - 1 - months
    return total // 12, total % 12 + 1


def _at(day: date, rng: random.Random) -> datetime:
    """A plausible working-hours time on `day`."""
    return datetime.combine(day, time(rng.randint(8, 17), rng.choice(range(0, 60, 5))))


def _between(start: date, end: date, rng: random.Random) -> date:
    if end <= start:
        return start
    return start + timedelta(days=rng.randint(0, (end - start).days))


def build(today: date) -> SampleData:
    """Every sample record as plain dicts with their ids, ready to insert.

    Each step draws from the same random generator, so the steps run in a fixed order.
    """
    rng = random.Random(SEED)
    orgs = _organizations(rng, today)
    people = _contacts(rng, orgs, today)
    deal_rows = _deals(rng, [org["id"] for org in orgs], _people_by_org(people), today)
    won_by_contact = _first_won_deal_by_contact(deal_rows)
    _set_contact_statuses(rng, people, won_by_contact)
    return {
        "organizations": orgs,
        "contacts": people,
        "deals": deal_rows,
        "activities": _activities(rng, deal_rows, people, won_by_contact, today),
    }


# Organizations


def _organizations(rng: random.Random, today: date) -> list[OrganizationRow]:
    return [
        _organization(rng, org_id, name, industry, website, today)
        for org_id, (name, industry, website) in enumerate(
            seed_data.ORGANIZATIONS, start=1
        )
    ]


def _organization(
    rng: random.Random, org_id: int, name: str, industry: str, website: str, today: date
) -> OrganizationRow:
    created = _at(today - A_YEAR - timedelta(days=60 - org_id), rng)
    return {
        "id": org_id,
        "name": name,
        "industry": industry,
        "website": f"https://{website}",
        "notes": rng.choice(seed_data.ORGANIZATION_NOTES) or None,
        "created_at": created,
        "updated_at": created,
    }


# Contacts


def _contacts(
    rng: random.Random, orgs: list[OrganizationRow], today: date
) -> list[ContactRow]:
    pairs = [
        (first, last)
        for first in seed_data.FIRST_NAMES
        for last in seed_data.LAST_NAMES
    ]
    names = rng.sample(pairs, CONTACT_COUNT)
    assignment = _organization_assignment(rng, [org["id"] for org in orgs])
    return [
        _contact(
            rng, contact_id, first, last, org_id, _email_domain(orgs, org_id), today
        )
        for contact_id, ((first, last), org_id) in enumerate(
            zip(names, assignment, strict=True), start=1
        )
    ]


def _organization_assignment(
    rng: random.Random, org_ids: list[int]
) -> list[int | None]:
    """Each contact's organization: every organization gets at least two, and a few contacts have none."""
    with_org = CONTACT_COUNT - CONTACTS_WITHOUT_ORGANIZATION
    assignment: list[int | None] = (org_ids * 2) + [
        rng.choice(org_ids) for _ in range(with_org - 2 * len(org_ids))
    ]
    rng.shuffle(assignment)
    return assignment + [None] * CONTACTS_WITHOUT_ORGANIZATION


def _email_domain(orgs: list[OrganizationRow], org_id: int | None) -> str:
    if org_id is None:
        return "mail.example"
    return orgs[org_id - 1]["website"].removeprefix("https://")


def _contact(
    rng: random.Random,
    contact_id: int,
    first: str,
    last: str,
    org_id: int | None,
    domain: str,
    today: date,
) -> ContactRow:
    created = _at(
        _between(today - A_YEAR - timedelta(days=30), today - timedelta(days=40), rng),
        rng,
    )
    return {
        "id": contact_id,
        "name": f"{first} {last}",
        "email": f"{first.lower()}.{last.lower()}@{domain}",
        "phone": f"(555) 01{rng.randint(0, 9)}-{rng.randint(1000, 9999)}",
        "job_title": rng.choice(seed_data.JOB_TITLES),
        "organization_id": org_id,
        "status": "lead",
        "created_at": created,
        "updated_at": created,
    }


def _people_by_org(people: list[ContactRow]) -> dict[int, list[ContactRow]]:
    grouped: dict[int, list[ContactRow]] = {}
    for person in people:
        if person["organization_id"] is not None:
            grouped.setdefault(person["organization_id"], []).append(person)
    return grouped


# Deals


def _deals(
    rng: random.Random,
    org_ids: list[int],
    people_by_org: dict[int, list[ContactRow]],
    today: date,
) -> list[DealRow]:
    stages = [stage for stage, count in STAGE_COUNTS.items() for _ in range(count)]
    names = rng.sample(seed_data.DEAL_NAMES, len(stages))
    open_indexes = [i for i, stage in enumerate(stages) if is_open(stage)]
    late_indexes = set(rng.sample(open_indexes, LATE_DEALS))
    won_months = _won_months_back(rng)
    deal_rows = []
    for index, (stage, name) in enumerate(zip(stages, names, strict=True)):
        org_id = rng.choice(org_ids)
        contact = _deal_contact(rng, stage, people_by_org[org_id])
        close, created = _deal_dates(
            rng, stage, today, late=index in late_indexes, won_months=won_months
        )
        deal_rows.append(
            _deal(rng, index + 1, name, stage, org_id, contact, close, created)
        )
    _number_board_positions(rng, deal_rows)
    return deal_rows


def _won_months_back(rng: random.Random) -> list[int]:
    """How many months ago each won deal closed: every one of the last 12 months gets one."""
    months = list(range(12)) + [
        rng.randrange(12) for _ in range(STAGE_COUNTS["won"] - 12)
    ]
    rng.shuffle(months)
    return months


def _deal_contact(
    rng: random.Random, stage: str, candidates: list[ContactRow]
) -> ContactRow | None:
    """A contact at the deal's organization. Won deals always have one, others now and then don't."""
    if stage != "won" and rng.random() < 0.12:
        return None
    return rng.choice(candidates)


def _deal_dates(
    rng: random.Random, stage: str, today: date, *, late: bool, won_months: list[int]
) -> tuple[date, date]:
    """The deal's close date and the day it was created. Takes one month from `won_months` for a won deal."""
    if stage == "won":
        close = _won_close_date(rng, today, won_months.pop())
        return close, close - timedelta(days=rng.randint(25, 90))
    if stage == "lost":
        window_start = date(*_months_ago(today, 11), 1)
        close = _between(window_start, today - timedelta(days=1), rng)
        return close, close - timedelta(days=rng.randint(25, 90))
    if late:
        close = today - timedelta(days=rng.randint(2, 25))
        return close, close - timedelta(days=rng.randint(30, 80))
    close = today + timedelta(days=rng.randint(5, 90))
    return close, today - timedelta(days=rng.randint(20, 120))


def _won_close_date(rng: random.Random, today: date, months_back: int) -> date:
    """A day in the month `months_back` months ago, no later than today."""
    year, month = _months_ago(today, months_back)
    last_day = (
        today.day
        if (year, month) == (today.year, today.month)
        else calendar.monthrange(year, month)[1]
    )
    return date(year, month, rng.randint(1, last_day))


def _deal(
    rng: random.Random,
    deal_id: int,
    name: str,
    stage: str,
    org_id: int,
    contact: ContactRow | None,
    close: date,
    created: date,
) -> DealRow:
    created_at = _at(created, rng)
    return {
        "id": deal_id,
        "name": name,
        "organization_id": org_id,
        "contact_id": contact["id"] if contact else None,
        "stage": stage,
        "value": int(
            round(2_000 + 118_000 * rng.random() ** 2, -2)
        ),  # mostly smaller deals
        "probability": USUAL_PROBABILITY[stage],
        "close_date": close,
        "position": 0,
        "created_at": created_at,
        "updated_at": created_at,
    }


def _number_board_positions(rng: random.Random, deal_rows: list[DealRow]) -> None:
    """Board order: a shuffled order in each column, numbered from 0."""
    for stage in STAGE_COUNTS:
        column = [deal for deal in deal_rows if deal["stage"] == stage]
        rng.shuffle(column)
        for position, deal in enumerate(column):
            deal["position"] = position


# Contact statuses


def _first_won_deal_by_contact(deal_rows: list[DealRow]) -> dict[int, DealRow]:
    """The earliest won deal of each contact that has won one."""
    first_won: dict[int, DealRow] = {}
    won = (deal for deal in deal_rows if deal["stage"] == "won")
    for deal in sorted(won, key=lambda d: d["close_date"]):
        if deal["contact_id"] is not None:
            first_won.setdefault(deal["contact_id"], deal)
    return first_won


def _set_contact_statuses(
    rng: random.Random, people: list[ContactRow], won_by_contact: dict[int, DealRow]
) -> None:
    """Every won deal's main contact is a customer, then fill to the counts."""
    for person in people:
        if person["id"] in won_by_contact:
            person["status"] = "customer"
    others = [p for p in people if p["status"] == "lead" and p["organization_id"]]
    rng.shuffle(others)
    customers_needed = STATUS_COUNTS["customer"] - len(won_by_contact)
    for person in others[:customers_needed]:
        person["status"] = "customer"
    rest = [p for p in people if p["status"] == "lead"]
    rng.shuffle(rest)
    for person in rest[: STATUS_COUNTS["qualified"]]:
        person["status"] = "qualified"


# Activities


@dataclass(frozen=True)
class _Subject:
    """The one record a user activity is logged on, and the days its activities can fall on."""

    deal_id: int | None
    contact_id: int | None
    created_on: date
    closed_on: date | None  # a closed deal's close date


def _activities(
    rng: random.Random,
    deal_rows: list[DealRow],
    people: list[ContactRow],
    won_by_contact: dict[int, DealRow],
    today: date,
) -> list[ActivityRow]:
    first_wins = {deal["id"] for deal in won_by_contact.values()}
    drafts = [
        entry
        for deal in deal_rows
        for entry in _stage_entries(rng, deal, first_wins, today)
    ]
    open_deals = [deal for deal in deal_rows if is_open(deal["stage"])]
    follow_ups = _follow_up_activities(rng, open_deals, people, today)
    drafts += follow_ups
    drafts += _spread_activities(
        rng, deal_rows, people, today, USER_ACTIVITIES - len(follow_ups)
    )
    drafts.sort(key=lambda row: row["occurred_at"])
    return [
        ActivityRow(**draft, id=index) for index, draft in enumerate(drafts, start=1)
    ]


def _activity(
    kind: str,
    description: str,
    occurred: datetime,
    *,
    deal_id: int | None = None,
    contact_id: int | None = None,
    follow_up: date | None = None,
    done: bool = False,
) -> ActivityDraft:
    return {
        "type": kind,
        "description": description,
        "occurred_at": occurred,
        "deal_id": deal_id,
        "contact_id": contact_id,
        "follow_up_date": follow_up,
        "follow_up_done": done,
        "created_at": occurred,
        "updated_at": occurred,
    }


def _stage_entries(
    rng: random.Random, deal: DealRow, first_wins: set[int], today: date
) -> list[ActivityDraft]:
    """The system entries that match the deal's stage, and "Became a customer" for a contact's first win."""
    stage = deal["stage"]
    if stage == "new":
        return [
            _activity(
                "system", "Deal created at New", deal["created_at"], deal_id=deal["id"]
            )
        ]
    previous = _previous_stage(rng, stage)
    moved_at = _moved_at(rng, deal, today)
    entries = [
        _activity(
            "system",
            f"Deal created at {STAGE_LABELS[previous]}",
            deal["created_at"],
            deal_id=deal["id"],
        ),
        _activity(
            "system",
            f"Moved from {STAGE_LABELS[previous]} to {STAGE_LABELS[stage]}",
            moved_at,
            deal_id=deal["id"],
        ),
    ]
    if deal["id"] in first_wins:
        entries.append(
            _activity(
                "system",
                "Became a customer",
                moved_at + timedelta(minutes=1),
                contact_id=deal["contact_id"],
            )
        )
    return entries


def _previous_stage(rng: random.Random, stage: str) -> str:
    if stage == "won":
        return rng.choice(["negotiation", "negotiation", "proposal"])
    if stage == "lost":
        return rng.choice(["qualified", "proposal", "negotiation"])
    return PREVIOUS_STAGE[stage]


def _moved_at(rng: random.Random, deal: DealRow, today: date) -> datetime:
    """When the deal moved into its stage: a closed deal on its close date, an open one since it was created."""
    if is_open(deal["stage"]):
        moved_on = _between(
            deal["created_at"].date() + timedelta(days=3),
            today - timedelta(days=1),
            rng,
        )
    else:
        moved_on = deal["close_date"]
    return max(_at(moved_on, rng), deal["created_at"] + timedelta(minutes=5))


def _deal_or_contact(
    rng: random.Random, deal_pool: list[DealRow], people: list[ContactRow]
) -> _Subject:
    if rng.random() < 0.6:
        deal = rng.choice(deal_pool)
        return _Subject(
            deal_id=deal["id"],
            contact_id=None,
            created_on=deal["created_at"].date(),
            closed_on=None if is_open(deal["stage"]) else deal["close_date"],
        )
    contact = rng.choice(people)
    return _Subject(
        deal_id=None,
        contact_id=contact["id"],
        created_on=contact["created_at"].date(),
        closed_on=None,
    )


def _user_activity(
    rng: random.Random,
    subject: _Subject,
    day: date,
    *,
    follow_up: date | None = None,
    done: bool = False,
) -> ActivityDraft:
    """A note, call or email on `day`."""
    kind = rng.choice(["note", "call", "call", "email", "email"])
    return _activity(
        kind,
        rng.choice(seed_data.DESCRIPTIONS[kind]),
        _at(day, rng),
        deal_id=subject.deal_id,
        contact_id=subject.contact_id,
        follow_up=follow_up,
        done=done,
    )


def _follow_up_plan(today: date) -> list[tuple[date, bool]]:
    """Each follow-up's date and whether it's done."""
    return (
        [(today - timedelta(days=days), False) for days in (1, 2, 4, 6, 9)]  # overdue
        + [
            (today + timedelta(days=days), False) for days in (0, 1, 2, 3, 5, 7)
        ]  # due soon
        + [
            (today + timedelta(days=days), False) for days in (12, 18, 25, 33, 41, 52)
        ]  # later
        + [
            (today - timedelta(days=days), True)
            for days in (3, 8, 15, 24, 40, 61, 90, 130, 170, 220)
        ]  # done
    )


def _follow_up_activities(
    rng: random.Random,
    open_deals: list[DealRow],
    people: list[ContactRow],
    today: date,
) -> list[ActivityDraft]:
    """The activities with follow-ups, on open deals and contacts."""
    yesterday = today - timedelta(days=1)
    drafts = []
    for follow_up, done in _follow_up_plan(today):
        subject = _deal_or_contact(rng, open_deals, people)
        occurred = min(follow_up, yesterday) - timedelta(days=rng.randint(1, 12))
        occurred = min(max(occurred, subject.created_on + timedelta(days=1)), yesterday)
        due = (
            min(max(follow_up, occurred + timedelta(days=2)), yesterday)
            if done
            else follow_up
        )
        drafts.append(_user_activity(rng, subject, occurred, follow_up=due, done=done))
    return drafts


def _spread_activities(
    rng: random.Random,
    deal_rows: list[DealRow],
    people: list[ContactRow],
    today: date,
    count: int,
) -> list[ActivityDraft]:
    """`count` activities without follow-ups, spread over the last 12 months."""
    yesterday = today - timedelta(days=1)
    drafts = []
    for _ in range(count):
        subject = _deal_or_contact(rng, deal_rows, people)
        start = max(today - A_YEAR, subject.created_on)
        end = min(subject.closed_on, yesterday) if subject.closed_on else yesterday
        drafts.append(_user_activity(rng, subject, _between(start, end, rng)))
    return drafts


def load(conn: Connection, today: date | None = None) -> None:
    """Insert the sample data for `today` (default: config.today())."""
    data = build(today or config.today())
    conn.execute(insert(organizations), data["organizations"])
    conn.execute(insert(contacts), data["contacts"])
    conn.execute(insert(deals), data["deals"])
    conn.execute(insert(activities), data["activities"])
    move_id_counters(conn)


def _move_id_counter(conn: Connection, table: Table) -> None:
    """Point the table's id counter after its highest id, so the next record doesn't collide."""
    counter = func.pg_get_serial_sequence(table.name, "id")
    next_id = select(func.coalesce(func.max(table.c.id), 0) + 1).scalar_subquery()
    conn.execute(select(func.setval(counter, next_id, False)))


def move_id_counters(conn: Connection) -> None:
    """On Postgres, move each id counter past the sample data's ids, which the seed chose itself.

    SQLite gives the next id from the highest one in the table, so it needs nothing.
    """
    if conn.dialect.name != "postgresql":
        return
    for table in RECORD_TABLES:
        _move_id_counter(conn, table)


def is_empty(conn: Connection) -> bool:
    return all(
        conn.execute(select(func.count()).select_from(table)).scalar_one() == 0
        for table in RECORD_TABLES
    )


def seed_if_empty(engine: Engine) -> bool:
    """Load the sample data into a new or empty database. True if it loaded."""
    with engine.begin() as conn:
        if not is_empty(conn):
            return False
        load(conn)
        return True


def reset(engine: Engine) -> None:
    """Drop every table, migrate again and load the sample data."""
    reset_schema(engine)
    with engine.begin() as conn:
        load(conn)


SUPABASE_REFUSED = (
    "The Supabase settings are set, so this would replace the whole team's data on "
    "Supabase with the sample data. Run `npm run seed -- --supabase` if that's what you mean."
)


def _arguments(argv: list[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="npm run seed",
        description="Reset the database to the sample data for today.",
    )
    parser.add_argument(
        "--supabase",
        action="store_true",
        help="reset Supabase's database, the whole team's data (decision 19)",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    """Reset the database. Supabase's only when asked by name (decision 19)."""
    asked_for_supabase = _arguments(argv).supabase
    try:
        on_supabase = not config.local_mode()
        url = config.database_url()
    except config.SettingsError as error:
        raise SystemExit(str(error)) from None
    if on_supabase and not asked_for_supabase:
        raise SystemExit(SUPABASE_REFUSED)
    engine = make_engine(url)
    reset(engine)
    engine.dispose()
    where = "Supabase" if on_supabase else config.db_path()
    print(f"Reset {where} to the sample data for {config.today().isoformat()}.")


if __name__ == "__main__":
    main()
