import pytest
from sqlalchemy import insert
from sqlalchemy.exc import IntegrityError

from backend.crm.tables import activities
from backend.tests.conftest import TODAY, api_activity, api_contact, api_deal, api_org


def test_log_on_a_contact(client):
    contact = api_contact(client)
    entry = api_activity(
        client,
        "contacts",
        contact["id"],
        "Sent the quote",
        type="email",
        occurred_at="2026-03-17T14:30:00",
        follow_up_date="2026-03-20",
    )
    assert entry["contact_id"] == contact["id"]
    assert entry["contact_name"] == "Jane Doe"
    assert entry["deal_id"] is None
    assert entry["occurred_at"] == "2026-03-17T14:30:00"
    assert entry["follow_up_date"] == "2026-03-20"
    assert entry["follow_up_done"] is False
    assert entry["is_overdue"] is False


def test_a_time_with_a_zone_is_kept_in_the_teams_time_zone(client, monkeypatch):
    """Decision 5: times are stored without a zone, in the team's time."""
    monkeypatch.setenv("ACCOUNTABLE_TIMEZONE", "Pacific/Auckland")
    contact = api_contact(client)
    entry = api_activity(
        client, "contacts", contact["id"], occurred_at="2026-03-17T14:30:00Z"
    )
    assert entry["occurred_at"] == "2026-03-18T03:30:00"


def test_log_on_a_deal_defaults_to_now(client):
    deal = api_deal(client, api_org(client)["id"])
    entry = api_activity(client, "deals", deal["id"], "Intro call")
    assert entry["deal_id"] == deal["id"]
    assert entry["deal_name"] == "Acme renewal"
    assert entry["contact_id"] is None
    assert entry["occurred_at"].startswith(TODAY.isoformat())


def test_activity_fields_are_checked(client):
    contact = api_contact(client)
    post = lambda body: client.post(
        f"/api/contacts/{contact['id']}/activities", json=body
    )
    assert (
        post({"type": "call", "description": ""}).json()["detail"]
        == "Description is required"
    )
    assert post({"type": "system", "description": "Sneaky"}).status_code == 422
    assert post({"type": "meeting", "description": "Lunch"}).status_code == 422
    assert post({"description": "No type"}).status_code == 422
    assert (
        client.post(
            "/api/contacts/999/activities", json={"type": "call", "description": "x"}
        ).status_code
        == 404
    )


def test_r9_exactly_one_record_at_the_database(conn):
    from backend.tests.conftest import make_contact, make_deal, make_org

    org = make_org(conn)
    contact = make_contact(conn)
    deal = make_deal(conn, org)
    base = {"type": "note", "description": "x", "occurred_at": TODAY}
    with pytest.raises(IntegrityError), conn.begin_nested():
        conn.execute(
            insert(activities).values(**base, contact_id=contact, deal_id=deal)
        )
    with pytest.raises(IntegrityError), conn.begin_nested():
        conn.execute(insert(activities).values(**base))


def test_edit_and_delete(client):
    contact = api_contact(client)
    entry = api_activity(client, "contacts", contact["id"], "Draft")
    edited = client.patch(
        f"/api/activities/{entry['id']}",
        json={"description": "Final", "type": "note", "follow_up_date": "2026-03-10"},
    ).json()
    assert edited["description"] == "Final"
    assert edited["type"] == "note"
    assert edited["is_overdue"] is True
    assert (
        client.patch(
            f"/api/activities/{entry['id']}", json={"description": ""}
        ).status_code
        == 422
    )

    assert client.delete(f"/api/activities/{entry['id']}").status_code == 204
    assert client.get(f"/api/contacts/{contact['id']}/timeline").json() == []
    assert client.delete(f"/api/activities/{entry['id']}").status_code == 404


def test_mark_a_follow_up_done(client):
    contact = api_contact(client)
    entry = api_activity(client, "contacts", contact["id"], follow_up_date="2026-03-01")
    assert entry["is_overdue"] is True
    done = client.patch(
        f"/api/activities/{entry['id']}", json={"follow_up_done": True}
    ).json()
    assert done["follow_up_done"] is True
    assert done["is_overdue"] is False
    cleared = client.patch(
        f"/api/activities/{entry['id']}", json={"follow_up_date": None}
    ).json()
    assert cleared["follow_up_done"] is False


def test_system_entries_cant_be_edited_or_deleted(client):
    deal = api_deal(client, api_org(client)["id"])
    system = client.get(f"/api/deals/{deal['id']}/timeline").json()[0]
    assert system["type"] == "system"
    response = client.patch(
        f"/api/activities/{system['id']}", json={"description": "Changed"}
    )
    assert response.status_code == 400
    assert response.json() == {"detail": "System entries can't be edited"}
    response = client.delete(f"/api/activities/{system['id']}")
    assert response.status_code == 400
    assert response.json() == {"detail": "System entries can't be deleted"}
    assert (
        client.get(f"/api/deals/{deal['id']}/timeline").json()[0]["description"]
        == "Deal created at New"
    )


def test_moving_a_done_follow_up_to_a_new_date_makes_it_not_done(client):
    contact = api_contact(client)
    entry = api_activity(
        client, "contacts", contact["id"], "Call back", follow_up_date="2026-03-10"
    )
    client.patch(f"/api/activities/{entry['id']}", json={"follow_up_done": True})
    same = client.patch(
        f"/api/activities/{entry['id']}", json={"follow_up_date": "2026-03-10"}
    ).json()
    assert same["follow_up_done"] is True  # the same date: still done
    moved = client.patch(
        f"/api/activities/{entry['id']}", json={"follow_up_date": "2026-03-25"}
    ).json()
    assert moved["follow_up_done"] is False
    both = client.patch(
        f"/api/activities/{entry['id']}",
        json={"follow_up_date": "2026-03-30", "follow_up_done": True},
    ).json()
    assert both["follow_up_done"] is True  # the request said so
