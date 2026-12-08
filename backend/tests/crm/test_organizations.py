from backend.tests.conftest import api_contact, api_deal, api_org


def test_add_get_list_and_edit(client):
    created = api_org(
        client,
        "Acme Corp",
        website="https://acme.example",
        industry="Retail",
        notes="Big",
    )
    assert created["name"] == "Acme Corp"
    assert created["contact_count"] == 0

    fetched = client.get(f"/api/organizations/{created['id']}").json()
    assert fetched["industry"] == "Retail"
    assert fetched["contacts"] == [] and fetched["deals"] == []

    names = [row["name"] for row in client.get("/api/organizations").json()]
    assert names == ["Acme Corp"]

    edited = client.patch(
        f"/api/organizations/{created['id']}",
        json={"industry": "Software", "notes": ""},
    )
    assert edited.status_code == 200
    assert edited.json()["industry"] == "Software"
    assert edited.json()["notes"] is None
    assert edited.json()["website"] == "https://acme.example"


def test_name_is_required(client):
    response = client.post("/api/organizations", json={"name": "  "})
    assert response.status_code == 422
    assert response.json()["detail"] == "Name is required"
    assert (
        client.post("/api/organizations", json={}).json()["detail"]
        == "Name is required"
    )

    org = api_org(client)
    assert (
        client.patch(f"/api/organizations/{org['id']}", json={"name": None}).status_code
        == 422
    )
    assert (
        client.patch(f"/api/organizations/{org['id']}", json={"name": ""}).status_code
        == 422
    )


def test_list_counts_contacts_open_deals_and_open_pipeline(client):
    org = api_org(client, "Acme Corp")
    other = api_org(client, "Beta Ltd")
    for name in ("Ann", "Bob"):
        api_contact(client, name, organization_id=org["id"])
    api_deal(client, org["id"], "Open one", value=10_000, stage="new")
    api_deal(client, org["id"], "Open two", value=5_500, stage="negotiation")
    api_deal(client, org["id"], "Won", value=99_000, stage="won")
    api_deal(client, org["id"], "Lost", value=1_000, stage="lost")

    rows = {row["name"]: row for row in client.get("/api/organizations").json()}
    assert rows["Acme Corp"]["contact_count"] == 2
    assert rows["Acme Corp"]["open_deal_count"] == 2
    assert rows["Acme Corp"]["open_pipeline"] == 15_500
    assert rows["Beta Ltd"]["contact_count"] == 0
    assert rows["Beta Ltd"]["open_pipeline"] == 0
    assert other["open_deal_count"] == 0


def test_page_has_its_contacts_and_deals(client):
    org = api_org(client)
    contact = api_contact(client, "Ann", organization_id=org["id"])
    deal = api_deal(client, org["id"], contact_id=contact["id"])
    api_contact(client, "Elsewhere")
    page = client.get(f"/api/organizations/{org['id']}").json()
    assert [c["id"] for c in page["contacts"]] == [contact["id"]]
    assert [d["id"] for d in page["deals"]] == [deal["id"]]


def test_missing_organization_is_404(client):
    for method, path in [
        ("get", "/api/organizations/999"),
        ("patch", "/api/organizations/999"),
        ("delete", "/api/organizations/999"),
        ("get", "/api/organizations/999/timeline"),
        ("get", "/api/organizations/999/delete-preview"),
    ]:
        kwargs = {"json": {"name": "X"}} if method == "patch" else {}
        response = getattr(client, method)(path, **kwargs)
        assert response.status_code == 404, path
        assert response.json() == {"detail": "Organization not found"}
