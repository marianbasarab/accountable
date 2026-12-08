from backend.tests.conftest import api_activity, api_contact, api_deal, api_org


def descriptions(client, path):
    return [e["description"] for e in client.get(path).json() if e["type"] != "system"]


def test_newest_first(client):
    contact = api_contact(client)
    api_activity(
        client, "contacts", contact["id"], "Middle", occurred_at="2026-03-10T09:00:00"
    )
    api_activity(
        client, "contacts", contact["id"], "Newest", occurred_at="2026-03-12T09:00:00"
    )
    api_activity(
        client, "contacts", contact["id"], "Oldest", occurred_at="2026-03-01T09:00:00"
    )
    assert descriptions(client, f"/api/contacts/{contact['id']}/timeline") == [
        "Newest",
        "Middle",
        "Oldest",
    ]


def test_r10_deal_activities_show_on_its_main_contact_and_follow_a_change(client):
    org = api_org(client)
    ann = api_contact(client, "Ann", organization_id=org["id"])
    bob = api_contact(client, "Bob", organization_id=org["id"])
    deal = api_deal(client, org["id"], contact_id=ann["id"])
    api_activity(
        client, "deals", deal["id"], "On the deal", occurred_at="2026-03-10T09:00:00"
    )
    api_activity(
        client, "contacts", ann["id"], "On Ann", occurred_at="2026-03-11T09:00:00"
    )

    ann_entries = client.get(f"/api/contacts/{ann['id']}/timeline").json()
    assert [e["description"] for e in ann_entries if e["type"] != "system"] == [
        "On Ann",
        "On the deal",
    ]
    on_deal = next(e for e in ann_entries if e["description"] == "On the deal")
    assert on_deal["deal_name"] == "Acme renewal"  # shown as "on Acme renewal"

    # A contact's own activities don't show on their deals.
    assert descriptions(client, f"/api/deals/{deal['id']}/timeline") == ["On the deal"]

    # Decision 2: a change of main contact moves the deal's activities, earlier ones too.
    client.patch(f"/api/deals/{deal['id']}", json={"contact_id": bob["id"]})
    assert descriptions(client, f"/api/contacts/{ann['id']}/timeline") == ["On Ann"]
    assert descriptions(client, f"/api/contacts/{bob['id']}/timeline") == [
        "On the deal"
    ]


def test_r11_organization_timeline(client):
    acme = api_org(client, "Acme Corp")
    beta = api_org(client, "Beta Ltd")
    ann = api_contact(client, "Ann", organization_id=acme["id"])
    acme_deal = api_deal(client, acme["id"], "Acme deal", contact_id=ann["id"])
    beta_deal = api_deal(
        client, beta["id"], "Beta deal", contact_id=ann["id"]
    )  # Ann is the main contact here too
    api_activity(
        client, "contacts", ann["id"], "On Ann", occurred_at="2026-03-01T09:00:00"
    )
    api_activity(
        client,
        "deals",
        acme_deal["id"],
        "On Acme deal",
        occurred_at="2026-03-02T09:00:00",
    )
    api_activity(
        client,
        "deals",
        beta_deal["id"],
        "On Beta deal",
        occurred_at="2026-03-03T09:00:00",
    )

    acme_entries = descriptions(client, f"/api/organizations/{acme['id']}/timeline")
    assert acme_entries == [
        "On Acme deal",
        "On Ann",
    ]  # each once, not the other organization's deal
    assert descriptions(client, f"/api/organizations/{beta['id']}/timeline") == [
        "On Beta deal"
    ]
    all_acme = client.get(f"/api/organizations/{acme['id']}/timeline").json()
    assert len({e["id"] for e in all_acme}) == len(all_acme)
