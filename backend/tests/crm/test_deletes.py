from sqlalchemy import func, select

from backend.crm.tables import activities, contacts, deals
from backend.tests.conftest import api_activity, api_contact, api_deal, api_org


def count(engine, table, *where):
    with engine.connect() as conn:
        return conn.execute(
            select(func.count()).select_from(table).where(*where)
        ).scalar_one()


def test_d1_organization(client, engine):
    acme = api_org(client, "Acme Corp")
    other = api_org(client, "Other")
    people = [
        api_contact(client, name, organization_id=acme["id"]) for name in ("Ann", "Bob")
    ]
    acme_deals = [
        api_deal(client, acme["id"], f"Deal {i}", contact_id=people[0]["id"])
        for i in range(3)
    ]
    kept_deal = api_deal(client, other["id"], "Elsewhere", contact_id=people[0]["id"])
    for deal in acme_deals:
        api_activity(client, "deals", deal["id"], "Call")
    api_activity(client, "contacts", people[0]["id"], "On Ann")
    api_activity(client, "deals", kept_deal["id"], "On elsewhere")

    preview = client.get(f"/api/organizations/{acme['id']}/delete-preview").json()
    # 3 deals, each with a created entry and a call; 2 contacts unlinked.
    assert preview == {"name": "Acme Corp", "deals": 3, "activities": 6, "contacts": 2}
    activities_before = count(engine, activities)

    assert client.delete(f"/api/organizations/{acme['id']}").status_code == 204
    assert client.get(f"/api/organizations/{acme['id']}").status_code == 404
    assert count(engine, deals, deals.c.organization_id == acme["id"]) == 0
    assert count(engine, activities) == activities_before - preview["activities"]
    for person in people:
        row = client.get(f"/api/contacts/{person['id']}").json()
        assert row["organization_id"] is None
    assert client.get(f"/api/deals/{kept_deal['id']}").status_code == 200
    assert count(engine, contacts) == 2
    assert [
        e["description"]
        for e in client.get(f"/api/contacts/{people[0]['id']}/timeline").json()
        if e["type"] != "system"
    ] == ["On elsewhere", "On Ann"]


def test_d2_contact(client, engine):
    org = api_org(client)
    ann = api_contact(client, "Ann", organization_id=org["id"])
    deal = api_deal(client, org["id"], contact_id=ann["id"])
    for i in range(4):
        api_activity(client, "contacts", ann["id"], f"On Ann {i}")
    api_activity(client, "deals", deal["id"], "On the deal")

    preview = client.get(f"/api/contacts/{ann['id']}/delete-preview").json()
    assert preview == {"name": "Ann", "deals": 1, "activities": 4, "contacts": 0}
    assert client.delete(f"/api/contacts/{ann['id']}").status_code == 204
    assert count(engine, activities, activities.c.contact_id == ann["id"]) == 0
    kept = client.get(f"/api/deals/{deal['id']}").json()
    assert kept["contact_id"] is None
    assert [
        e["description"] for e in client.get(f"/api/deals/{deal['id']}/timeline").json()
    ] == [
        "On the deal",
        "Deal created at New",
    ]


def test_d3_deal(client, engine):
    org = api_org(client)
    first = api_deal(client, org["id"], "First")
    doomed = api_deal(client, org["id"], "Doomed")
    api_activity(client, "deals", doomed["id"], "Call")
    preview = client.get(f"/api/deals/{doomed['id']}/delete-preview").json()
    assert preview == {"name": "Doomed", "deals": 0, "activities": 2, "contacts": 0}
    assert client.delete(f"/api/deals/{doomed['id']}").status_code == 204
    assert count(engine, activities, activities.c.deal_id == doomed["id"]) == 0
    assert (
        client.get(f"/api/deals/{first['id']}").json()["position"] == 0
    )  # the column closes up


def test_previews_with_nothing_linked(client):
    org = api_org(client, "Empty")
    contact = api_contact(client, "Nobody")
    assert client.get(f"/api/organizations/{org['id']}/delete-preview").json() == {
        "name": "Empty",
        "deals": 0,
        "activities": 0,
        "contacts": 0,
    }
    assert client.get(f"/api/contacts/{contact['id']}/delete-preview").json() == {
        "name": "Nobody",
        "deals": 0,
        "activities": 0,
        "contacts": 0,
    }
