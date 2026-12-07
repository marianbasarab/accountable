"""Builds the sample data: the same records every time for a given day, dated relative to today.

Run as `uv run python -m backend.crm.seed` (or `npm run seed`) to reset the database.
"""

import calendar
import random
from datetime import date, datetime, time, timedelta

from sqlalchemy import Connection, Engine, func, insert, select

from backend.core import config
from backend.core.db import create_all, drop_all, make_engine
from backend.crm import seed_data
from backend.crm.rules import STAGE_LABELS, USUAL_PROBABILITY
from backend.crm.tables import activities, contacts, deals, organizations

SEED = 2026
STAGE_COUNTS = {"new": 7, "qualified": 7, "proposal": 6, "negotiation": 5, "won": 17, "lost": 8}
STATUS_COUNTS = {"customer": 20, "qualified": 15}  # the rest are leads
CONTACT_COUNT = 60
CONTACTS_WITHOUT_ORGANIZATION = 6
LATE_DEALS = 5
USER_ACTIVITIES = 150
PREVIOUS_STAGE = {"qualified": "new", "proposal": "qualified", "negotiation": "proposal"}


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


def build(today: date) -> dict[str, list[dict]]:
    """Every sample record as plain dicts with their ids, ready to insert."""
    rng = random.Random(SEED)
    year_ago = today - timedelta(days=365)

    # Organizations
    orgs = []
    for index, (name, industry, website) in enumerate(seed_data.ORGANIZATIONS, start=1):
        created = _at(year_ago - timedelta(days=60 - index), rng)
        orgs.append(
            {
                "id": index,
                "name": name,
                "industry": industry,
                "website": f"https://{website}",
                "notes": rng.choice(seed_data.ORGANIZATION_NOTES) or None,
                "created_at": created,
                "updated_at": created,
            }
        )

    # Contacts: every organization gets at least two, and a few have none.
    pairs = [(first, last) for first in seed_data.FIRST_NAMES for last in seed_data.LAST_NAMES]
    names = rng.sample(pairs, CONTACT_COUNT)
    with_org = CONTACT_COUNT - CONTACTS_WITHOUT_ORGANIZATION
    org_ids = [org["id"] for org in orgs]
    assignment = (org_ids * 2) + [rng.choice(org_ids) for _ in range(with_org - 2 * len(orgs))]
    rng.shuffle(assignment)
    assignment += [None] * CONTACTS_WITHOUT_ORGANIZATION

    people = []
    for index, ((first, last), org_id) in enumerate(zip(names, assignment), start=1):
        domain = orgs[org_id - 1]["website"].removeprefix("https://") if org_id else "mail.example"
        created = _at(_between(year_ago - timedelta(days=30), today - timedelta(days=40), rng), rng)
        people.append(
            {
                "id": index,
                "name": f"{first} {last}",
                "email": f"{first.lower()}.{last.lower()}@{domain}",
                "phone": f"(555) 01{rng.randint(0, 9)}-{rng.randint(1000, 9999)}",
                "job_title": rng.choice(seed_data.JOB_TITLES),
                "organization_id": org_id,
                "status": "lead",
                "created_at": created,
                "updated_at": created,
            }
        )
    people_by_org: dict[int, list[dict]] = {}
    for person in people:
        if person["organization_id"]:
            people_by_org.setdefault(person["organization_id"], []).append(person)

    # Deals
    stages = [stage for stage, count in STAGE_COUNTS.items() for _ in range(count)]
    deal_names = rng.sample(seed_data.DEAL_NAMES, len(stages))
    open_indexes = [i for i, stage in enumerate(stages) if stage not in ("won", "lost")]
    late_indexes = set(rng.sample(open_indexes, LATE_DEALS))
    won_months = list(range(12)) + [rng.randrange(12) for _ in range(STAGE_COUNTS["won"] - 12)]
    rng.shuffle(won_months)
    window_start = date(*_months_ago(today, 11), 1)

    deal_rows = []
    for index, (stage, name) in enumerate(zip(stages, deal_names)):
        org_id = rng.choice(org_ids)
        candidates = people_by_org[org_id]
        if stage == "won":
            contact = rng.choice(candidates)
        elif rng.random() < 0.12:
            contact = None
        else:
            contact = rng.choice(candidates)

        if stage == "won":
            year, month = _months_ago(today, won_months.pop())
            last_day = today.day if (year, month) == (today.year, today.month) else calendar.monthrange(year, month)[1]
            close = date(year, month, rng.randint(1, last_day))
            created = close - timedelta(days=rng.randint(25, 90))
        elif stage == "lost":
            close = _between(window_start, today - timedelta(days=1), rng)
            created = close - timedelta(days=rng.randint(25, 90))
        elif index in late_indexes:
            close = today - timedelta(days=rng.randint(2, 25))
            created = close - timedelta(days=rng.randint(30, 80))
        else:
            close = today + timedelta(days=rng.randint(5, 90))
            created = today - timedelta(days=rng.randint(20, 120))
        created_at = _at(created, rng)
        deal_rows.append(
            {
                "id": index + 1,
                "name": name,
                "organization_id": org_id,
                "contact_id": contact["id"] if contact else None,
                "stage": stage,
                "value": int(round(2_000 + 118_000 * rng.random() ** 2, -2)),  # mostly smaller deals
                "probability": USUAL_PROBABILITY[stage],
                "close_date": close,
                "position": 0,
                "created_at": created_at,
                "updated_at": created_at,
            }
        )

    # Board order: a shuffled order in each column, numbered from 0.
    for stage in STAGE_COUNTS:
        column = [deal for deal in deal_rows if deal["stage"] == stage]
        rng.shuffle(column)
        for position, deal in enumerate(column):
            deal["position"] = position

    # Contact statuses: every won deal's main contact is a customer, then fill to the counts.
    won_by_contact: dict[int, dict] = {}
    for deal in sorted((d for d in deal_rows if d["stage"] == "won"), key=lambda d: d["close_date"]):
        won_by_contact.setdefault(deal["contact_id"], deal)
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

    entries: list[dict] = []

    def entry(kind, description, occurred, *, deal_id=None, contact_id=None, follow_up=None, done=False):
        entries.append(
            {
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
        )

    # System entries that match each deal's stage.
    for deal in deal_rows:
        stage = deal["stage"]
        if stage == "new":
            entry("system", "Deal created at New", deal["created_at"], deal_id=deal["id"])
            continue
        if stage == "won":
            previous = rng.choice(["negotiation", "negotiation", "proposal"])
        elif stage == "lost":
            previous = rng.choice(["qualified", "proposal", "negotiation"])
        else:
            previous = PREVIOUS_STAGE[stage]
        entry("system", f"Deal created at {STAGE_LABELS[previous]}", deal["created_at"], deal_id=deal["id"])
        if stage in ("won", "lost"):
            moved_on = deal["close_date"]
        else:
            moved_on = _between(deal["created_at"].date() + timedelta(days=3), today - timedelta(days=1), rng)
        moved_at = max(_at(moved_on, rng), deal["created_at"] + timedelta(minutes=5))
        entry(
            "system",
            f"Moved from {STAGE_LABELS[previous]} to {STAGE_LABELS[stage]}",
            moved_at,
            deal_id=deal["id"],
        )
        if stage == "won" and won_by_contact.get(deal["contact_id"]) is deal:
            entry("system", "Became a customer", moved_at + timedelta(minutes=1), contact_id=deal["contact_id"])

    # Notes, calls and emails. First the ones with follow-ups, on open deals and contacts.
    open_deals = [d for d in deal_rows if d["stage"] not in ("won", "lost")]
    yesterday = today - timedelta(days=1)

    def user_activity(on_deal: dict | None, on_contact: dict | None, occurred_day: date, **follow):
        kind = rng.choice(["note", "call", "call", "email", "email"])
        entry(
            kind,
            rng.choice(seed_data.DESCRIPTIONS[kind]),
            _at(occurred_day, rng),
            deal_id=on_deal["id"] if on_deal else None,
            contact_id=on_contact["id"] if on_contact else None,
            **follow,
        )

    def deal_or_contact(deal_pool: list[dict]) -> tuple[dict | None, dict | None]:
        if rng.random() < 0.6:
            return rng.choice(deal_pool), None
        return None, rng.choice(people)

    follow_up_plan = (
        [(today - timedelta(days=days), False) for days in (1, 2, 4, 6, 9)]  # overdue
        + [(today + timedelta(days=days), False) for days in (0, 1, 2, 3, 5, 7)]  # due soon
        + [(today + timedelta(days=days), False) for days in (12, 18, 25, 33, 41, 52)]  # later
        + [(today - timedelta(days=days), True) for days in (3, 8, 15, 24, 40, 61, 90, 130, 170, 220)]  # done
    )
    for follow_up, done in follow_up_plan:
        on_deal, on_contact = deal_or_contact(open_deals)
        latest = min(follow_up, yesterday)
        occurred = latest - timedelta(days=rng.randint(1, 12))
        record = on_deal or on_contact
        occurred = min(max(occurred, record["created_at"].date() + timedelta(days=1)), yesterday)
        if done:
            follow_up = min(max(follow_up, occurred + timedelta(days=2)), yesterday)
        user_activity(on_deal, on_contact, occurred, follow_up=follow_up, done=done)

    # Then the rest, spread over the last 12 months.
    for _ in range(USER_ACTIVITIES - len(follow_up_plan)):
        on_deal, on_contact = deal_or_contact(deal_rows)
        if on_deal:
            start = max(year_ago, on_deal["created_at"].date())
            end = min(on_deal["close_date"], yesterday) if on_deal["stage"] in ("won", "lost") else yesterday
        else:
            start, end = max(year_ago, on_contact["created_at"].date()), yesterday
        user_activity(on_deal, on_contact, _between(start, end, rng))

    entries.sort(key=lambda row: row["occurred_at"])
    for index, row in enumerate(entries, start=1):
        row["id"] = index

    return {"organizations": orgs, "contacts": people, "deals": deal_rows, "activities": entries}


def load(conn: Connection, today: date | None = None) -> None:
    """Insert the sample data for `today` (default: config.today())."""
    data = build(today or config.today())
    conn.execute(insert(organizations), data["organizations"])
    conn.execute(insert(contacts), data["contacts"])
    conn.execute(insert(deals), data["deals"])
    conn.execute(insert(activities), data["activities"])


def is_empty(conn: Connection) -> bool:
    return all(
        conn.execute(select(func.count()).select_from(table)).scalar_one() == 0
        for table in (organizations, contacts, deals, activities)
    )


def seed_if_empty(engine: Engine) -> bool:
    """Load the sample data into a new or empty database. True if it loaded."""
    with engine.begin() as conn:
        if not is_empty(conn):
            return False
        load(conn)
        return True


def reset(engine: Engine) -> None:
    """Drop every table, create them again and load the sample data."""
    drop_all(engine)
    create_all(engine)
    with engine.begin() as conn:
        load(conn)


def main() -> None:
    path = config.db_path()
    engine = make_engine(path)
    reset(engine)
    engine.dispose()
    print(f"Reset {path} to the sample data for {config.today().isoformat()}.")


if __name__ == "__main__":
    main()
