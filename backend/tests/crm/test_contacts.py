from backend.tests.conftest import api_contact, api_org


def test_add_get_list_and_edit(client):
    org = api_org(client)
    created = api_contact(
        client,
        "Jane Doe",
        email="jane@acme.example",
        phone="(555) 010-1234",
        job_title="Buyer",
        organization_id=org["id"],
    )
    assert created["status"] == "lead"
    assert created["organization_name"] == "Acme Corp"

    page = client.get(f"/api/contacts/{created['id']}").json()
    assert page["email"] == "jane@acme.example"
    assert page["deals"] == []

    edited = client.patch(
        f"/api/contacts/{created['id']}",
        json={"status": "qualified", "organization_id": None},
    )
    assert edited.json()["status"] == "qualified"
    assert edited.json()["organization_id"] is None
    assert edited.json()["organization_name"] is None

    assert [c["name"] for c in client.get("/api/contacts").json()] == ["Jane Doe"]


def test_saves_without_an_organization(client):
    contact = api_contact(client, "Solo Lead")
    assert contact["organization_id"] is None


def test_required_fields_and_email_format(client):
    assert (
        client.post("/api/contacts", json={"name": ""}).json()["detail"]
        == "Name is required"
    )
    bad = client.post("/api/contacts", json={"name": "Jane", "email": "not-an-email"})
    assert bad.status_code == 422
    assert bad.json()["detail"].startswith("Email:")
    assert (
        client.post("/api/contacts", json={"name": "Jane", "email": ""}).status_code
        == 201
    )
    assert (
        client.post("/api/contacts", json={"name": "Jane", "status": "vip"}).status_code
        == 422
    )
    assert (
        client.post(
            "/api/contacts", json={"name": "Jane", "organization_id": 999}
        ).status_code
        == 422
    )
    contact = api_contact(client)
    assert (
        client.patch(
            f"/api/contacts/{contact['id']}", json={"status": None}
        ).status_code
        == 422
    )


def test_filter_by_status(client):
    api_contact(client, "Lead One")
    api_contact(client, "Lead Two", status="lead")
    api_contact(client, "Qual", status="qualified")
    api_contact(client, "Cust", status="customer")
    names = lambda status: [
        c["name"] for c in client.get(f"/api/contacts?status={status}").json()
    ]
    assert names("lead") == ["Lead One", "Lead Two"]
    assert names("qualified") == ["Qual"]
    assert names("customer") == ["Cust"]
    assert len(client.get("/api/contacts").json()) == 4
    assert client.get("/api/contacts?status=vip").status_code == 422


def test_missing_contact_is_404(client):
    assert client.get("/api/contacts/999").status_code == 404
    assert client.patch("/api/contacts/999", json={"name": "X"}).status_code == 404
    assert client.delete("/api/contacts/999").status_code == 404
    assert client.get("/api/contacts/999/timeline").json() == {
        "detail": "Contact not found"
    }
