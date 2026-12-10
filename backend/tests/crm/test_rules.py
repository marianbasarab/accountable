from datetime import date, datetime, timedelta

import pytest
from sqlalchemy import select

from backend.core.users import save_user
from backend.crm import rules
from backend.crm.tables import activities, contacts, deals
from backend.tests.conftest import PAT, TODAY, make_contact, make_deal, make_org


@pytest.fixture
def person(conn):
    """The person whose change the rules carry out, saved as a request would save them."""
    save_user(conn, PAT)
    return PAT


def deal_row(conn, deal_id):
    return conn.execute(select(deals).where(deals.c.id == deal_id)).one()


def entries(conn, **where):
    query = select(activities.c.description).where(activities.c.type == "system")
    for key, value in where.items():
        query = query.where(activities.c[key] == value)
    return [row.description for row in conn.execute(query.order_by(activities.c.id))]


# Stages and usual probabilities


def test_usual_probability_per_stage():
    assert rules.USUAL_PROBABILITY == {
        "new": 10,
        "qualified": 25,
        "proposal": 50,
        "negotiation": 75,
        "won": 100,
        "lost": 0,
    }
    assert rules.STAGES == (
        "new",
        "qualified",
        "proposal",
        "negotiation",
        "won",
        "lost",
    )


def test_open_stages():
    assert [s for s in rules.STAGES if rules.is_open(s)] == [
        "new",
        "qualified",
        "proposal",
        "negotiation",
    ]


# R1: probability on stage change


def test_r1_stage_change_without_probability_takes_the_usual_one(conn, person):
    deal = make_deal(conn, make_org(conn), stage="new", probability=10)
    rules.apply_stage_change(conn, deal, "proposal", person)
    assert deal_row(conn, deal).probability == 50


def test_r1_stage_change_with_probability_keeps_it(conn, person):
    deal = make_deal(conn, make_org(conn), stage="new", probability=10)
    rules.apply_stage_change(conn, deal, "proposal", person, probability=65)
    assert deal_row(conn, deal).probability == 65


def test_r1_hand_set_probability_survives_when_the_stage_stays(conn, person):
    deal = make_deal(conn, make_org(conn), stage="proposal", probability=65)
    rules.apply_stage_change(conn, deal, "proposal", person)
    row = deal_row(conn, deal)
    assert row.probability == 65
    assert row.stage == "proposal"


# R2: close date on Won or Lost


@pytest.mark.parametrize("stage", ["won", "lost"])
def test_r2_won_or_lost_sets_close_date_to_today(conn, person, stage):
    deal = make_deal(
        conn, make_org(conn), stage="negotiation", close_date=date(2026, 5, 1)
    )
    rules.apply_stage_change(conn, deal, stage, person)
    assert deal_row(conn, deal).close_date == TODAY


def test_r2_close_date_given_in_the_same_request_is_kept(conn, person):
    deal = make_deal(
        conn, make_org(conn), stage="negotiation", close_date=date(2026, 5, 1)
    )
    rules.apply_stage_change(conn, deal, "won", person, close_date=date(2026, 3, 2))
    assert deal_row(conn, deal).close_date == date(2026, 3, 2)


def test_r2_moving_back_out_of_won_keeps_the_close_date(conn, person):
    deal = make_deal(
        conn, make_org(conn), stage="won", probability=100, close_date=date(2026, 3, 1)
    )
    rules.apply_stage_change(conn, deal, "negotiation", person)
    row = deal_row(conn, deal)
    assert row.close_date == date(2026, 3, 1)
    assert row.probability == 75


def test_r2_open_stage_change_keeps_the_close_date(conn, person):
    deal = make_deal(conn, make_org(conn), stage="new", close_date=date(2026, 5, 1))
    rules.apply_stage_change(conn, deal, "qualified", person)
    assert deal_row(conn, deal).close_date == date(2026, 5, 1)


# R3: Won makes the main contact a customer


def test_r3_won_makes_the_main_contact_a_customer_once(conn, person):
    org = make_org(conn)
    contact = make_contact(conn, status="qualified", organization_id=org)
    deal = make_deal(conn, org, stage="negotiation", contact_id=contact)
    rules.apply_stage_change(conn, deal, "won", person)
    status = conn.execute(
        select(contacts.c.status).where(contacts.c.id == contact)
    ).scalar_one()
    assert status == "customer"
    assert entries(conn, contact_id=contact) == ["Became a customer"]
    stamp = conn.execute(
        select(contacts.c.updated_by, contacts.c.updated_at).where(
            contacts.c.id == contact
        )
    ).one()
    assert stamp.updated_by == PAT.id
    assert stamp.updated_at.date() == TODAY

    other = make_deal(
        conn, org, name="Second deal", stage="proposal", contact_id=contact
    )
    rules.apply_stage_change(conn, other, "won", person)
    assert entries(conn, contact_id=contact) == ["Became a customer"]


def test_r3_no_entry_when_already_a_customer(conn, person):
    org = make_org(conn)
    contact = make_contact(conn, status="customer", organization_id=org)
    deal = make_deal(conn, org, stage="negotiation", contact_id=contact)
    rules.apply_stage_change(conn, deal, "won", person)
    assert entries(conn, contact_id=contact) == []


def test_r3_nothing_without_a_main_contact(conn, person):
    deal = make_deal(conn, make_org(conn), stage="negotiation")
    rules.apply_stage_change(conn, deal, "won", person)
    assert entries(conn, deal_id=deal) == ["Moved from Negotiation to Won"]
    assert len(entries(conn)) == 1


def test_r3_lost_leaves_the_contact_alone(conn, person):
    org = make_org(conn)
    contact = make_contact(conn, status="lead", organization_id=org)
    deal = make_deal(conn, org, stage="negotiation", contact_id=contact)
    rules.apply_stage_change(conn, deal, "lost", person)
    status = conn.execute(
        select(contacts.c.status).where(contacts.c.id == contact)
    ).scalar_one()
    assert status == "lead"


def test_decision_3_moving_out_of_won_keeps_the_customer(conn, person):
    org = make_org(conn)
    contact = make_contact(conn, status="lead", organization_id=org)
    deal = make_deal(conn, org, stage="negotiation", contact_id=contact)
    rules.apply_stage_change(conn, deal, "won", person)
    rules.apply_stage_change(conn, deal, "proposal", person)
    status = conn.execute(
        select(contacts.c.status).where(contacts.c.id == contact)
    ).scalar_one()
    assert status == "customer"


# R4 and A5: system entries


def test_r4_every_stage_change_adds_an_entry(conn, person):
    deal = make_deal(conn, make_org(conn), stage="proposal")
    rules.apply_stage_change(conn, deal, "negotiation", person)
    rules.apply_stage_change(conn, deal, "lost", person)
    assert entries(conn, deal_id=deal) == [
        "Moved from Proposal to Negotiation",
        "Moved from Negotiation to Lost",
    ]


def test_r4_no_entry_when_the_stage_stays(conn, person):
    deal = make_deal(conn, make_org(conn), stage="proposal")
    rules.apply_stage_change(conn, deal, "proposal", person)
    assert entries(conn, deal_id=deal) == []


def test_system_entries_are_timed_now(conn, person):
    deal = make_deal(conn, make_org(conn), stage="proposal")
    rules.apply_stage_change(conn, deal, "negotiation", person)
    row = conn.execute(select(activities).where(activities.c.deal_id == deal)).one()
    assert row.occurred_at.date() == TODAY
    assert row.type == "system"
    assert row.follow_up_date is None


def test_a5_system_entries_are_added_by_the_person_whose_change_wrote_them(
    conn, person
):
    deal = make_deal(conn, make_org(conn), stage="proposal")
    rules.add_created_entry(conn, deal, "proposal", person)
    rules.apply_stage_change(conn, deal, "negotiation", person)
    rows = conn.execute(select(activities).where(activities.c.deal_id == deal)).all()
    assert [(row.created_by, row.updated_by) for row in rows] == [
        (PAT.id, PAT.id),
        (PAT.id, PAT.id),
    ]
    assert deal_row(conn, deal).updated_by == PAT.id


def test_a5_deal_created_entry(conn, person):
    deal = make_deal(conn, make_org(conn), stage="proposal")
    rules.add_created_entry(conn, deal, "proposal", person)
    assert entries(conn, deal_id=deal) == ["Deal created at Proposal"]


# R5: expected revenue


@pytest.mark.parametrize(
    ("value", "probability", "expected"),
    [
        (10_000, 25, 2_500),
        (48_500, 75, 36_375),
        (1_001, 50, 501),  # 500.5 rounds up
        (999, 10, 100),  # 99.9 rounds to 100
        (1_234, 10, 123),  # 123.4 rounds down
        (5_000, 0, 0),
        (5_000, 100, 5_000),
    ],
)
def test_r5_expected_revenue_rounds_to_the_nearest_dollar(value, probability, expected):
    assert rules.expected_revenue(value, probability) == expected


# R6 and DL4: late


def test_r6_late_only_for_open_deals_before_today():
    yesterday = TODAY - timedelta(days=1)
    assert rules.is_late("proposal", yesterday, TODAY)
    assert not rules.is_late("proposal", TODAY, TODAY)
    assert not rules.is_late("proposal", TODAY + timedelta(days=1), TODAY)
    assert not rules.is_late("won", yesterday, TODAY)
    assert not rules.is_late("lost", yesterday, TODAY)


# R12: overdue and due soon


def test_r12_overdue_and_due_soon_at_the_edges():
    day = lambda n: TODAY + timedelta(days=n)
    assert rules.is_overdue(day(-1), False, TODAY)
    assert not rules.is_overdue(day(0), False, TODAY)
    assert not rules.is_overdue(day(-1), True, TODAY)
    assert not rules.is_overdue(None, False, TODAY)

    assert not rules.is_due_soon(day(-1), False, TODAY)
    assert rules.is_due_soon(day(0), False, TODAY)
    assert rules.is_due_soon(day(7), False, TODAY)
    assert not rules.is_due_soon(day(8), False, TODAY)
    assert not rules.is_due_soon(day(3), True, TODAY)
    assert not rules.is_due_soon(None, False, TODAY)


# R7: board order, as a pure function (the frontend's board.ts uses the same cases)

REORDER_CASES = [
    # (column before, deal, index, column after)
    ([1, 2, 3, 4], 1, 2, [2, 3, 1, 4]),  # down within the column
    ([1, 2, 3, 4], 4, 1, [1, 4, 2, 3]),  # up within the column
    ([1, 2, 3, 4], 3, 0, [3, 1, 2, 4]),  # to the top
    ([1, 2, 3, 4], 2, 3, [1, 3, 4, 2]),  # to the end
    ([1, 2, 3], 9, 1, [1, 9, 2, 3]),  # in from another column
    ([], 9, 0, [9]),  # into an empty column
    ([1, 2], 9, 10, [1, 2, 9]),  # index past the end
    ([1, 2], 9, -3, [9, 1, 2]),  # negative index goes to the top
]


@pytest.mark.parametrize(("before", "deal", "index", "after"), REORDER_CASES)
def test_r7_reorder(before, deal, index, after):
    assert rules.reorder(before, deal, index) == after


def column(conn, stage):
    rows = conn.execute(
        select(deals.c.id, deals.c.position)
        .where(deals.c.stage == stage)
        .order_by(deals.c.position)
    ).all()
    return [row.id for row in rows], [row.position for row in rows]


def test_r7_place_within_a_column_renumbers_from_zero(conn):
    org = make_org(conn)
    ids = [
        make_deal(conn, org, name=f"D{i}", stage="new", position=i * 3)
        for i in range(4)
    ]
    rules.place_deal(conn, ids[0], "new", 2)
    order, positions = column(conn, "new")
    assert order == [ids[1], ids[2], ids[0], ids[3]]
    assert positions == [0, 1, 2, 3]


def test_r7_place_into_another_column_renumbers_both(conn):
    org = make_org(conn)
    new = [
        make_deal(conn, org, name=f"N{i}", stage="new", position=i) for i in range(3)
    ]
    qual = [
        make_deal(conn, org, name=f"Q{i}", stage="qualified", position=i)
        for i in range(2)
    ]
    conn.execute(deals.update().where(deals.c.id == new[1]).values(stage="qualified"))
    rules.place_deal(conn, new[1], "qualified", 1, from_stage="new")
    assert column(conn, "new") == ([new[0], new[2]], [0, 1])
    assert column(conn, "qualified") == ([qual[0], new[1], qual[1]], [0, 1, 2])


def test_r7_place_into_an_empty_column_past_the_end(conn):
    org = make_org(conn)
    deal = make_deal(conn, org, stage="proposal", position=0)
    conn.execute(deals.update().where(deals.c.id == deal).values(stage="won"))
    rules.place_deal(conn, deal, "won", 5, from_stage="proposal")
    assert column(conn, "won") == ([deal], [0])
    assert column(conn, "proposal") == ([], [])


# R8: new deals and stage changes from the form go to the top


def test_r8_new_deal_goes_to_the_top(conn):
    org = make_org(conn)
    first = make_deal(conn, org, name="First", stage="new", position=0)
    second = make_deal(conn, org, name="Second", stage="new", position=1)
    added = make_deal(conn, org, name="Added", stage="new", position=99)
    rules.place_deal(conn, added, "new", 0)
    assert column(conn, "new") == ([added, first, second], [0, 1, 2])


def test_r8_stage_change_from_the_form_goes_to_the_top(conn, person):
    org = make_org(conn)
    moving = make_deal(conn, org, name="Moving", stage="new", position=0)
    staying = make_deal(conn, org, name="Staying", stage="qualified", position=0)
    rules.apply_stage_change(conn, moving, "qualified", person)
    rules.place_deal(conn, moving, "qualified", 0, from_stage="new")
    assert column(conn, "qualified") == ([moving, staying], [0, 1])


# Decision 17: renumbering a column isn't a change to the other deals

LAST_WEEK = datetime(2026, 3, 11, 9, 0)


def stamps(conn, ids):
    rows = conn.execute(
        select(deals.c.id, deals.c.updated_at, deals.c.updated_by)
        .where(deals.c.id.in_(ids))
        .order_by(deals.c.id)
    )
    return [(row.updated_at, row.updated_by) for row in rows]


def test_decision_17_renumbering_stamps_no_one(conn):
    org = make_org(conn)
    ids = [
        make_deal(
            conn, org, name=f"D{i}", stage=stage, position=i, updated_at=LAST_WEEK
        )
        for i, stage in enumerate(["new", "new", "new", "qualified", "qualified"])
    ]
    before = stamps(conn, ids)
    rules.place_deal(conn, ids[0], "qualified", 1, from_stage="new")
    rules.renumber(conn, "new")
    assert stamps(conn, ids) == before == [(LAST_WEEK, None)] * 5
