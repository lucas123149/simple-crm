import pytest
from rest_framework.test import APIClient

from crm.models import Activity, Contact

pytestmark = pytest.mark.django_db

URL = "/api/v1/inbound/messages/"


def payload(**overrides):
    data = {
        "channel": "whatsapp",
        "from": "+5511977776666",
        "name": "Cliente Fictício",
        "text": "Olá, quero saber dos planos",
        "external_id": "wamid.ABC123",
        "timestamp": "2026-11-17T10:00:00-03:00",
    }
    data.update(overrides)
    return data


def test_inbound_requires_token():
    assert APIClient().post(URL, payload(), format="json").status_code == 401


def test_inbound_creates_contact_and_activity(api):
    resp = api.post(URL, payload(), format="json")
    assert resp.status_code == 201, resp.content
    body = resp.json()
    assert body["created"] and body["contact_created"]
    contact = Contact.objects.get(phone="+5511977776666")
    assert contact.name == "Cliente Fictício"
    act = Activity.objects.get(pk=body["activity_id"])
    assert act.kind == Activity.Kind.MESSAGE_IN
    assert act.contact == contact
    assert act.text == "Olá, quero saber dos planos"
    assert act.payload["external_id"] == "wamid.ABC123"


def test_inbound_is_idempotent_by_external_id(api):
    first = api.post(URL, payload(), format="json").json()
    again = api.post(URL, payload(text="repetida"), format="json")
    assert again.status_code == 200
    assert again.json() == {**first, "created": False, "contact_created": False}
    assert Activity.objects.filter(kind=Activity.Kind.MESSAGE_IN).count() == 1


def test_inbound_reuses_existing_contact(api):
    contact = Contact.objects.create(name="Já Existe", phone="+5511977776666")
    body = api.post(URL, payload(**{"from": "55 11 97777-6666"}), format="json").json()
    assert body["contact_id"] == contact.id
    assert not body["contact_created"]
    contact.refresh_from_db()
    assert contact.name == "Já Existe"


def test_inbound_without_external_id_always_creates(api):
    api.post(URL, payload(external_id=""), format="json")
    api.post(URL, payload(external_id=""), format="json")
    assert Activity.objects.filter(kind=Activity.Kind.MESSAGE_IN).count() == 2


def test_inbound_rejects_invalid_phone(api):
    assert api.post(URL, payload(**{"from": "abc"}), format="json").status_code == 400
