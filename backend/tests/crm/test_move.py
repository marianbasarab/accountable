from backend.tests.conftest import KIM, PAT, TODAY, api_contact, api_deal, api_org


def board(client, stage):
    rows = [d for d in client.get("/api/deals").json() if d["stage"] == stage]
    return [d["name"] for d in sorted(rows, key=lambda d: d["position"])]


def test_move_to_won_updates_everything_together(client):
    org = api_org(client)
    contact = api_contact(client, "Ann", organization_id=org["id"], status="lead")
    deal = api_deal(
        client,
        org["id"],
        "Moving",
        stage="negotiation",
        contact_id=contact["id"],
        close_date="2026-06-01",
    )
    api_deal(client, org["id"], "Won A", stage="won", close_date="2026-02-01")
    api_deal(client, org["id"], "Won B", stage="won", close_date="2026-02-02")

    response = client.post(
        f"/api/deals/{deal['id']}/move", json={"stage": "won", "index": 1}
    )
    assert response.status_code == 200
    moved = response.json()
    assert moved["stage"] == "won"
    assert moved["probability"] == 100
    assert moved["close_date"] == TODAY.isoformat()
    assert moved["position"] == 1
    assert board(client, "won") == ["Won B", "Moving", "Won A"]
    assert board(client, "negotiation") == []

    contact_page = client.get(f"/api/contacts/{contact['id']}").json()
    assert contact_page["status"] == "customer"
    entries = [
        e["description"]
        for e in client.get(f"/api/contacts/{contact['id']}/timeline").json()
    ]
    assert "Became a customer" in entries
    assert "Moved from Negotiation to Won" in entries


def test_move_within_a_column(client):
    org = api_org(client)
    deals = {
        name: api_deal(client, org["id"], name, stage="proposal")
        for name in ("C", "B", "A")
    }
    assert board(client, "proposal") == ["A", "B", "C"]
    client.post(
        f"/api/deals/{deals['A']['id']}/move", json={"stage": "proposal", "index": 2}
    )
    assert board(client, "proposal") == ["B", "C", "A"]
    client.post(
        f"/api/deals/{deals['C']['id']}/move", json={"stage": "proposal", "index": 0}
    )
    assert board(client, "proposal") == ["C", "B", "A"]
    timeline = client.get(f"/api/deals/{deals['A']['id']}/timeline").json()
    assert [e["description"] for e in timeline] == [
        "Deal created at Proposal"
    ]  # no stage change, no entry
    positions = sorted(d["position"] for d in client.get("/api/deals").json())
    assert positions == [0, 1, 2]


def test_move_across_columns_renumbers_both(client):
    org = api_org(client)
    a = api_deal(client, org["id"], "A", stage="new")
    api_deal(client, org["id"], "B", stage="new")
    api_deal(client, org["id"], "Q", stage="qualified")
    client.post(f"/api/deals/{a['id']}/move", json={"stage": "qualified", "index": 5})
    rows = {d["name"]: d for d in client.get("/api/deals").json()}
    assert board(client, "qualified") == ["Q", "A"]
    assert rows["A"]["probability"] == 25
    assert rows["B"]["position"] == 0


def test_invalid_stage_is_refused_with_nothing_changed(client):
    org = api_org(client)
    deal = api_deal(client, org["id"], stage="proposal")
    before = client.get(f"/api/deals/{deal['id']}").json()
    response = client.post(
        f"/api/deals/{deal['id']}/move", json={"stage": "maybe", "index": 0}
    )
    assert response.status_code == 422
    assert (
        client.post(
            f"/api/deals/{deal['id']}/move", json={"stage": "won", "index": -1}
        ).status_code
        == 422
    )
    assert client.get(f"/api/deals/{deal['id']}").json() == before
    assert len(client.get(f"/api/deals/{deal['id']}/timeline").json()) == 1


def test_move_is_a_change_by_the_mover_and_renumbering_stamps_no_one(
    client, other_client
):
    """AU9 and decision 17: only the moved deal records who moved it."""
    org = api_org(client)
    moving = api_deal(client, org["id"], "Moving", stage="new")
    api_deal(client, org["id"], "Left behind", stage="new")
    api_deal(client, org["id"], "Pushed down", stage="qualified")
    other_client.post(
        f"/api/deals/{moving['id']}/move", json={"stage": "qualified", "index": 0}
    )
    rows = {d["name"]: d for d in client.get("/api/deals").json()}
    assert rows["Moving"]["updated_by"] == KIM.email
    assert rows["Left behind"]["updated_by"] == PAT.name
    assert rows["Pushed down"]["updated_by"] == PAT.name
    assert [rows["Left behind"]["position"], rows["Pushed down"]["position"]] == [0, 1]
