from backend.tests.conftest import TODAY, api_contact, api_deal, api_org


def test_add_get_list_and_edit(client):
    org = api_org(client)
    contact = api_contact(client, "Ann", organization_id=org["id"])
    deal = api_deal(
        client,
        org["id"],
        "Big deal",
        contact_id=contact["id"],
        stage="proposal",
        value=48_500,
    )
    assert deal["organization_name"] == "Acme Corp"
    assert deal["contact_name"] == "Ann"
    assert deal["probability"] == 50  # the stage's usual one when none is given
    assert deal["expected_revenue"] == 24_250
    assert deal["position"] == 0

    assert client.get(f"/api/deals/{deal['id']}").json()["name"] == "Big deal"
    assert [d["name"] for d in client.get("/api/deals").json()] == ["Big deal"]

    edited = client.patch(
        f"/api/deals/{deal['id']}", json={"value": 50_000, "probability": 65}
    )
    assert edited.json()["value"] == 50_000
    assert edited.json()["probability"] == 65
    assert edited.json()["stage"] == "proposal"


def test_deal_created_entry(client):
    deal = api_deal(client, api_org(client)["id"], stage="qualified")
    entries = client.get(f"/api/deals/{deal['id']}/timeline").json()
    assert [(e["type"], e["description"]) for e in entries] == [
        ("system", "Deal created at Qualified")
    ]


def test_required_fields_and_their_errors(client):
    org = api_org(client)
    base = {
        "name": "Deal",
        "organization_id": org["id"],
        "value": 100,
        "close_date": "2026-04-01",
    }

    def detail(**changes):
        body = {
            key: value for key, value in {**base, **changes}.items() if value is not ...
        }
        response = client.post("/api/deals", json=body)
        assert response.status_code == 422, body
        return response.json()["detail"]

    assert detail(name="") == "Name is required"
    assert detail(organization_id=...) == "Organization id is required"
    assert detail(organization_id=999) == "Organization not found"
    assert detail(contact_id=999) == "Contact not found"
    assert detail(value=-1).startswith("Value:")
    assert detail(value=...) == "Value is required"
    assert detail(probability=101).startswith("Probability:")
    assert detail(probability=-1).startswith("Probability:")
    assert detail(close_date=...) == "Close date is required"
    assert detail(stage="maybe").startswith("Stage:")

    deal = api_deal(client, org["id"])
    assert (
        client.patch(
            f"/api/deals/{deal['id']}", json={"organization_id": None}
        ).status_code
        == 422
    )
    assert (
        client.patch(f"/api/deals/{deal['id']}", json={"value": -5}).status_code == 422
    )


def test_list_flags_late_and_expected_revenue(client):
    org = api_org(client)
    yesterday = "2026-03-17"
    late = api_deal(
        client, org["id"], "Late", stage="proposal", close_date=yesterday, value=10_001
    )
    on_time = api_deal(
        client, org["id"], "On time", stage="proposal", close_date=TODAY.isoformat()
    )
    won = api_deal(client, org["id"], "Won", stage="won", close_date="2026-01-01")
    rows = {row["name"]: row for row in client.get("/api/deals").json()}
    assert rows["Late"]["is_late"] is True
    assert rows["Late"]["days_late"] == 1
    assert rows["Late"]["expected_revenue"] == 5_001  # 5,000.5 rounds up
    assert rows["On time"]["is_late"] is False
    assert rows["Won"]["is_late"] is False
    assert rows["Won"]["days_late"] == 0
    assert {late["id"], on_time["id"], won["id"]} == {
        row["id"] for row in rows.values()
    }


def test_new_deals_go_to_the_top_of_their_stage(client):
    org = api_org(client)
    first = api_deal(client, org["id"], "First")
    second = api_deal(client, org["id"], "Second")
    rows = {row["id"]: row["position"] for row in client.get("/api/deals").json()}
    assert rows == {second["id"]: 0, first["id"]: 1}


def test_stage_change_from_the_form(client):
    org = api_org(client)
    contact = api_contact(client, "Ann", organization_id=org["id"], status="qualified")
    staying = api_deal(
        client, org["id"], "Already won", stage="won", close_date="2026-02-01"
    )
    deal = api_deal(
        client,
        org["id"],
        "Moving",
        stage="negotiation",
        contact_id=contact["id"],
        close_date="2026-05-01",
    )
    # The form sends only the fields that changed, so no close date: it becomes today (R2).
    edited = client.patch(
        f"/api/deals/{deal['id']}", json={"stage": "won", "probability": 100}
    ).json()
    assert edited["stage"] == "won"
    assert edited["close_date"] == TODAY.isoformat()
    assert edited["position"] == 0  # R8
    assert client.get(f"/api/deals/{staying['id']}").json()["position"] == 1
    assert client.get(f"/api/contacts/{contact['id']}").json()["status"] == "customer"
    descriptions = [
        e["description"] for e in client.get(f"/api/deals/{deal['id']}/timeline").json()
    ]
    assert descriptions[0] == "Moved from Negotiation to Won"


def test_stage_change_from_the_form_with_a_new_close_date_keeps_it(client):
    deal = api_deal(
        client, api_org(client)["id"], stage="negotiation", close_date="2026-05-01"
    )
    edited = client.patch(
        f"/api/deals/{deal['id']}", json={"stage": "lost", "close_date": "2026-03-01"}
    ).json()
    assert edited["close_date"] == "2026-03-01"
    assert edited["probability"] == 0


def test_stage_change_with_the_current_close_date_keeps_it(client):
    """R2: a close date sent in the same request is kept, even when it's the one the deal had."""
    deal = api_deal(
        client, api_org(client)["id"], stage="negotiation", close_date="2026-05-01"
    )
    edited = client.patch(
        f"/api/deals/{deal['id']}", json={"stage": "won", "close_date": "2026-05-01"}
    ).json()
    assert edited["close_date"] == "2026-05-01"


def test_value_too_large_is_refused_with_a_message(client):
    org = api_org(client)
    response = client.post(
        "/api/deals",
        json={
            "name": "Huge",
            "organization_id": org["id"],
            "value": 10**20,
            "close_date": "2026-05-01",
        },
    )
    assert response.status_code == 422
    assert response.json()["detail"].startswith("Value:")
    deal = api_deal(client, org["id"], value=1_000_000_000)
    assert deal["value"] == 1_000_000_000
    assert (
        client.patch(
            f"/api/deals/{deal['id']}", json={"value": 1_000_000_001}
        ).status_code
        == 422
    )


def test_missing_deal_is_404(client):
    assert client.get("/api/deals/999").status_code == 404
    assert client.patch("/api/deals/999", json={"value": 1}).status_code == 404
    assert (
        client.post(
            "/api/deals/999/move", json={"stage": "won", "index": 0}
        ).status_code
        == 404
    )
    assert client.delete("/api/deals/999").json() == {"detail": "Deal not found"}
