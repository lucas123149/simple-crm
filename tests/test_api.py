import pytest
from rest_framework.test import APIClient

from crm.models import Activity, Contact, Deal

pytestmark = pytest.mark.django_db


def test_api_requires_auth():
    resp = APIClient().get("/api/v1/contacts/")
    assert resp.status_code == 401


def test_api_rejects_bad_token():
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION="Token invalido")
    assert client.get("/api/v1/contacts/").status_code == 401


def test_api_root_with_token(api):
    resp = api.get("/api/v1/")
    assert resp.status_code == 200
    assert "contacts" in resp.json()


def test_contact_crud_and_filters(api):
    resp = api.post(
        "/api/v1/contacts/",
        {"name": "Fulano", "phone": "+55 (11) 98888-7777", "tags": ["lead", "whatsapp"]},
        format="json",
    )
    assert resp.status_code == 201, resp.content
    data = resp.json()
    assert data["phone"] == "+5511988887777"
    assert sorted(data["tags"]) == ["lead", "whatsapp"]

    cid = data["id"]
    assert api.patch(f"/api/v1/contacts/{cid}/", {"company": "ACME"}, format="json").json()["company"] == "ACME"
    assert api.get("/api/v1/contacts/?tag=lead").json()["count"] == 1
    assert api.get("/api/v1/contacts/?tag=outra").json()["count"] == 0
    assert api.get("/api/v1/contacts/?phone=5511988887777").json()["count"] == 1

    dup = api.post("/api/v1/contacts/", {"name": "Outro", "phone": "+5511988887777"}, format="json")
    assert dup.status_code == 400
    bad = api.post("/api/v1/contacts/", {"name": "Outro", "phone": "123"}, format="json")
    assert bad.status_code == 400

    assert api.delete(f"/api/v1/contacts/{cid}/").status_code == 204
    assert not Contact.objects.exists()


def test_contacts_without_phone_do_not_conflict(api):
    assert api.post("/api/v1/contacts/", {"name": "A"}, format="json").status_code == 201
    assert api.post("/api/v1/contacts/", {"name": "B"}, format="json").status_code == 201


def test_deal_crud(api, user, stages):
    resp = api.post("/api/v1/deals/", {"title": "Venda", "stage": stages[0].id, "value": "100.50"}, format="json")
    assert resp.status_code == 201, resp.content
    data = resp.json()
    assert data["pipeline"] == stages[0].pipeline_id
    assert data["owner"] == user.id
    assert api.get(f"/api/v1/deals/?stage={stages[0].id}").json()["count"] == 1
    assert api.delete(f"/api/v1/deals/{data['id']}/").status_code == 204


def test_pipeline_and_stage_endpoints(api, manager_api, pipeline):
    data = api.get(f"/api/v1/pipelines/{pipeline.id}/").json()
    assert [s["name"] for s in data["stages"]] == ["Novo", "Contato", "Proposta", "Fechamento"]
    # sem permissão de gestor: só leitura
    assert api.post("/api/v1/stages/", {"pipeline": pipeline.id, "name": "X"}, format="json").status_code == 403
    assert api.post("/api/v1/tags/", {"name": "X"}, format="json").status_code == 403
    resp = manager_api.post("/api/v1/stages/", {"pipeline": pipeline.id, "name": "Negociação", "order": 3}, format="json")
    assert resp.status_code == 201
    assert api.get(f"/api/v1/stages/?pipeline={pipeline.id}").json()["count"] == 5


def test_move_deal_creates_activity(api, user, stages):
    deal = Deal.objects.create(title="Venda", stage=stages[0], owner=user)
    resp = api.post(f"/api/v1/deals/{deal.id}/move/", {"stage": stages[2].id}, format="json")
    assert resp.status_code == 200
    assert resp.json()["stage"] == stages[2].id
    act = Activity.objects.get(deal=deal, kind=Activity.Kind.STAGE_CHANGE)
    assert act.text == "Novo → Proposta"
    assert act.author == user
    assert act.payload["to_stage"]["id"] == stages[2].id


def test_patch_stage_also_creates_activity(api, user, stages):
    deal = Deal.objects.create(title="Venda", stage=stages[0], owner=user)
    api.patch(f"/api/v1/deals/{deal.id}/", {"stage": stages[1].id}, format="json")
    assert Activity.objects.filter(deal=deal, kind=Activity.Kind.STAGE_CHANGE).count() == 1
    api.patch(f"/api/v1/deals/{deal.id}/", {"title": "Outro"}, format="json")
    assert Activity.objects.filter(deal=deal, kind=Activity.Kind.STAGE_CHANGE).count() == 1


def test_create_note_activity(api, user, stages):
    contact = Contact.objects.create(name="X", phone="+5511900000009")
    deal = Deal.objects.create(title="Venda", stage=stages[0], owner=user, contact=contact)
    resp = api.post("/api/v1/activities/", {"deal": deal.id, "text": "ligar amanhã"}, format="json")
    assert resp.status_code == 201
    assert resp.json()["contact"] == contact.id
    bad = api.post("/api/v1/activities/", {"deal": deal.id, "kind": "stage_change"}, format="json")
    assert bad.status_code == 400


def test_openapi_docs_public(client):
    assert client.get("/api/schema/").status_code == 200
    assert client.get("/api/docs/").status_code == 200
