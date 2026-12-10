"""Who added and last changed each record, and when (AU8, AU9, decision 17)."""

from datetime import datetime, timedelta

import pytest

from backend.core import config
from backend.crm.seed import load
from backend.tests.conftest import (
    KIM,
    PAT,
    api_activity,
    api_contact,
    api_deal,
    api_org,
)

ADDED = datetime(2026, 3, 18, 9, 0)
LATER = ADDED + timedelta(hours=2)


class Clock:
    def __init__(self, start: datetime):
        self.now = start

    def move_to(self, moment: datetime) -> None:
        self.now = moment


@pytest.fixture
def clock(monkeypatch):
    """The app's clock, held at ADDED until a test moves it."""
    clock = Clock(ADDED)
    monkeypatch.setattr(config, "now", lambda: clock.now)
    return clock


def iso(moment: datetime) -> str:
    return moment.isoformat()


def stamps(record: dict) -> tuple:
    return (
        record["created_by"],
        record["created_at"],
        record["updated_by"],
        record["updated_at"],
    )


def added_by_pat(at: datetime = ADDED) -> tuple:
    return (PAT.name, iso(at), PAT.name, iso(at))


def changed_by_kim(added_at: datetime = ADDED, changed_at: datetime = LATER) -> tuple:
    """Added by Pat, then changed by Kim, who has no name and so shows as their email."""
    return (PAT.name, iso(added_at), KIM.email, iso(changed_at))


# Adding


def test_adding_each_kind_of_record_records_the_person_and_the_time(client, clock):
    org = api_org(client)
    contact = api_contact(client, organization_id=org["id"])
    deal = api_deal(client, org["id"], contact_id=contact["id"])
    on_contact = api_activity(client, "contacts", contact["id"])
    on_deal = api_activity(client, "deals", deal["id"])

    for record in (org, contact, deal, on_contact, on_deal):
        assert stamps(record) == added_by_pat()


def test_lists_and_pages_give_the_names(client, clock):
    org = api_org(client)
    contact = api_contact(client, organization_id=org["id"])
    api_deal(client, org["id"], contact_id=contact["id"])

    page = client.get(f"/api/organizations/{org['id']}").json()
    reads = [
        client.get("/api/organizations").json()[0],
        client.get("/api/contacts").json()[0],
        client.get("/api/deals").json()[0],
        page,
        page["contacts"][0],
        page["deals"][0],
        client.get(f"/api/contacts/{contact['id']}").json()["deals"][0],
    ]
    assert [stamps(record) for record in reads] == [added_by_pat()] * len(reads)


# Changing


def edit(client, kind: str, record_id: int):
    bodies = {
        "organizations": {"industry": "Retail"},
        "contacts": {"job_title": "Buyer"},
        "deals": {"value": 25_000},
        "activities": {"description": "Called again"},
    }
    response = client.patch(f"/api/{kind}/{record_id}", json=bodies[kind])
    assert response.status_code == 200, response.text
    return response.json()


def one_of_each(client) -> dict[str, dict]:
    org = api_org(client)
    contact = api_contact(client, organization_id=org["id"])
    deal = api_deal(client, org["id"])
    return {
        "organizations": org,
        "contacts": contact,
        "deals": deal,
        "activities": api_activity(client, "contacts", contact["id"]),
    }


def test_editing_records_the_editor_and_keeps_the_creator(client, other_client, clock):
    records = one_of_each(client)
    clock.move_to(LATER)
    for kind, record in records.items():
        assert stamps(edit(other_client, kind, record["id"])) == changed_by_kim()


def test_a_second_edit_by_the_creator_shows_their_name_again(
    client, other_client, clock
):
    org = api_org(client)
    clock.move_to(LATER)
    edit(other_client, "organizations", org["id"])
    clock.move_to(LATER + timedelta(hours=1))
    again = edit(client, "organizations", org["id"])
    assert stamps(again) == (
        PAT.name,
        iso(ADDED),
        PAT.name,
        iso(LATER + timedelta(hours=1)),
    )


def test_an_empty_edit_changes_nothing(client, other_client, clock):
    org = api_org(client)
    clock.move_to(LATER)
    response = other_client.patch(f"/api/organizations/{org['id']}", json={})
    assert stamps(response.json()) == added_by_pat()


def test_ticking_a_follow_up_stamps_the_activity(client, other_client, clock):
    contact = api_contact(client)
    entry = api_activity(client, "contacts", contact["id"], follow_up_date="2026-03-20")
    clock.move_to(LATER)
    ticked = other_client.patch(
        f"/api/activities/{entry['id']}", json={"follow_up_done": True}
    ).json()
    assert ticked["follow_up_done"] is True
    assert stamps(ticked) == changed_by_kim()


# The board (decision 17)


def board(client) -> dict[str, dict]:
    return {deal["name"]: deal for deal in client.get("/api/deals").json()}


def test_a_move_stamps_the_moved_deal_and_leaves_the_others_in_both_columns(
    client, other_client, clock
):
    org = api_org(client)
    for name in ("N1", "N2", "Moving"):
        api_deal(client, org["id"], name, stage="new")
    for name in ("Q1", "Q2"):
        api_deal(client, org["id"], name, stage="qualified")
    moving = board(client)["Moving"]

    clock.move_to(LATER)
    response = other_client.post(
        f"/api/deals/{moving['id']}/move", json={"stage": "qualified", "index": 1}
    )
    assert response.status_code == 200

    after = board(client)
    assert stamps(after.pop("Moving")) == changed_by_kim()
    assert {name: stamps(deal) for name, deal in after.items()} == {
        name: added_by_pat() for name in ("N1", "N2", "Q1", "Q2")
    }
    assert [after["N1"]["position"], after["N2"]["position"]] == [1, 0]


def test_a_move_within_its_column_stamps_only_the_moved_deal(
    client, other_client, clock
):
    org = api_org(client)
    for name in ("C", "B", "A"):
        api_deal(client, org["id"], name, stage="proposal")
    clock.move_to(LATER)
    other_client.post(
        f"/api/deals/{board(client)['A']['id']}/move",
        json={"stage": "proposal", "index": 2},
    )
    after = board(client)
    assert stamps(after["A"]) == changed_by_kim()
    assert stamps(after["B"]) == stamps(after["C"]) == added_by_pat()


def test_a_new_deal_leaves_the_rest_of_its_column_as_it_was(
    client, other_client, clock
):
    org = api_org(client)
    first = api_deal(client, org["id"], "First", stage="new")
    clock.move_to(LATER)
    api_deal(other_client, org["id"], "Second", stage="new")
    assert stamps(board(client)["First"]) == stamps(first) == added_by_pat()


def test_deleting_a_deal_leaves_the_rest_of_its_column_as_it_was(
    client, other_client, clock
):
    org = api_org(client)
    api_deal(client, org["id"], "Staying", stage="new")
    going = api_deal(client, org["id"], "Going", stage="new")
    clock.move_to(LATER)
    other_client.delete(f"/api/deals/{going['id']}")
    assert stamps(board(client)["Staying"]) == added_by_pat()


# What the app changes because of the person's change (AU9)


def test_system_entries_are_added_by_the_person_whose_change_wrote_them(
    client, other_client, clock
):
    org = api_org(client)
    deal = api_deal(client, org["id"], stage="negotiation")
    clock.move_to(LATER)
    other_client.post(
        f"/api/deals/{deal['id']}/move", json={"stage": "won", "index": 0}
    )
    entries = client.get(f"/api/deals/{deal['id']}/timeline").json()
    assert [(e["description"], e["created_by"], e["updated_by"]) for e in entries] == [
        ("Moved from Negotiation to Won", KIM.email, KIM.email),
        ("Deal created at Negotiation", PAT.name, PAT.name),
    ]


def test_r3_the_new_customer_is_changed_by_the_person(client, other_client, clock):
    org = api_org(client)
    contact = api_contact(client, organization_id=org["id"], status="qualified")
    deal = api_deal(client, org["id"], stage="negotiation", contact_id=contact["id"])
    clock.move_to(LATER)
    other_client.patch(f"/api/deals/{deal['id']}", json={"stage": "won"})
    customer = client.get(f"/api/contacts/{contact['id']}").json()
    assert customer["status"] == "customer"
    assert stamps(customer) == changed_by_kim()
    entry = client.get(f"/api/contacts/{contact['id']}/timeline").json()[0]
    assert (entry["description"], entry["created_by"]) == (
        "Became a customer",
        KIM.email,
    )


def test_d1_contacts_losing_their_organization_are_changed_by_the_person_deleting(
    client, other_client, clock
):
    org = api_org(client)
    contact = api_contact(client, organization_id=org["id"])
    elsewhere = api_contact(client, "Elsewhere", organization_id=api_org(client)["id"])
    clock.move_to(LATER)
    other_client.delete(f"/api/organizations/{org['id']}")
    unlinked = client.get(f"/api/contacts/{contact['id']}").json()
    assert unlinked["organization_id"] is None
    assert stamps(unlinked) == changed_by_kim()
    assert stamps(client.get(f"/api/contacts/{elsewhere['id']}").json()) == (
        added_by_pat()
    )


def test_d2_deals_losing_their_main_contact_are_changed_by_the_person_deleting(
    client, other_client, clock
):
    org = api_org(client)
    contact = api_contact(client, organization_id=org["id"])
    deal = api_deal(client, org["id"], contact_id=contact["id"])
    other = api_deal(client, org["id"], "Other deal")
    clock.move_to(LATER)
    other_client.delete(f"/api/contacts/{contact['id']}")
    unlinked = client.get(f"/api/deals/{deal['id']}").json()
    assert unlinked["contact_id"] is None
    assert stamps(unlinked) == changed_by_kim()
    assert stamps(client.get(f"/api/deals/{other['id']}").json()) == added_by_pat()


# The sample data and the dashboard


def test_sample_records_have_no_author(client, engine):
    with engine.begin() as conn:
        load(conn)
    reads = [
        client.get("/api/organizations/1").json(),
        client.get("/api/contacts/1").json(),
        client.get("/api/deals/1").json(),
        client.get("/api/deals/1/timeline").json()[0],
    ]
    for record in reads:
        assert (record["created_by"], record["updated_by"]) == (None, None)


def test_the_dashboards_recent_activity_carries_the_names(client, other_client, clock):
    contact = api_contact(client)
    api_activity(client, "contacts", contact["id"], "Pat's call")
    clock.move_to(LATER)
    api_activity(other_client, "contacts", contact["id"], "Kim's call")
    recent = client.get("/api/dashboard").json()["recent"]
    assert [(e["description"], e["created_by"]) for e in recent] == [
        ("Kim's call", KIM.email),
        ("Pat's call", PAT.name),
    ]
