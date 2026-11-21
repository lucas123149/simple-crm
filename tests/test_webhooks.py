import json
from unittest import mock

import pytest

from crm.models import Contact, Deal, Tag, WebhookDelivery, WebhookEndpoint
from crm.webhooks import sign, verify_signature

pytestmark = pytest.mark.django_db


def fake_response(status=200, text="ok"):
    return mock.Mock(status_code=status, text=text)


def test_sign_known_vector():
    # Vetor conferido com: printf '{"a":1}' | openssl dgst -sha256 -hmac segredo
    expected = "sha256=" + __import__("hmac").new(b"segredo", b'{"a":1}', "sha256").hexdigest()
    assert sign("segredo", b'{"a":1}') == expected
    assert verify_signature("segredo", b'{"a":1}', expected)
    assert not verify_signature("segredo", b'{"a":2}', expected)
    assert not verify_signature("outro", b'{"a":1}', expected)
    assert not verify_signature("segredo", b'{"a":1}', None)


def test_move_deal_sends_signed_webhook(api, user, stages, django_capture_on_commit_callbacks):
    endpoint = WebhookEndpoint.objects.create(url="https://exemplo.test/hook", events=["deal.stage_changed"])
    deal = Deal.objects.create(title="Venda", stage=stages[0], owner=user)

    with mock.patch("crm.webhooks.requests.post", return_value=fake_response()) as post:
        with django_capture_on_commit_callbacks(execute=True):
            resp = api.post(f"/api/v1/deals/{deal.id}/move/", {"stage": stages[1].id}, format="json")
    assert resp.status_code == 200

    post.assert_called_once()
    args, kwargs = post.call_args
    assert args[0] == endpoint.url
    body = kwargs["data"]
    assert kwargs["headers"]["X-SimpleCRM-Event"] == "deal.stage_changed"
    assert verify_signature(endpoint.secret, body, kwargs["headers"]["X-SimpleCRM-Signature"])
    payload = json.loads(body)
    assert payload["event"] == "deal.stage_changed"
    assert payload["data"]["from_stage"]["name"] == "Novo"
    assert payload["data"]["to_stage"]["name"] == "Contato"

    delivery = WebhookDelivery.objects.get()
    assert delivery.success and delivery.status_code == 200


def test_only_subscribed_and_active_endpoints(api, django_capture_on_commit_callbacks):
    WebhookEndpoint.objects.create(url="https://a.test/", events=["deal.created"])
    WebhookEndpoint.objects.create(url="https://b.test/", events=["contact.created"], active=False)
    sub = WebhookEndpoint.objects.create(url="https://c.test/", events=["contact.created", "tag.added"])

    with mock.patch("crm.webhooks.requests.post", return_value=fake_response()) as post:
        with django_capture_on_commit_callbacks(execute=True):
            api.post("/api/v1/contacts/", {"name": "Z", "tags": ["vip"]}, format="json")

    urls = [c.args[0] for c in post.call_args_list]
    assert urls == [sub.url, sub.url]
    events = sorted(json.loads(c.kwargs["data"])["event"] for c in post.call_args_list)
    assert events == ["contact.created", "tag.added"]
    created = next(json.loads(c.kwargs["data"]) for c in post.call_args_list if "contact.created" in c.kwargs["data"].decode())
    assert created["data"]["tags"] == ["vip"]


def test_failed_delivery_is_recorded(django_capture_on_commit_callbacks):
    import requests

    WebhookEndpoint.objects.create(url="https://fora.test/", events=["contact.created"])
    with mock.patch("crm.webhooks.requests.post", side_effect=requests.ConnectionError("recusado")):
        with django_capture_on_commit_callbacks(execute=True):
            Contact.objects.create(name="Y")
    delivery = WebhookDelivery.objects.get()
    assert not delivery.success
    assert delivery.status_code is None
    assert "recusado" in delivery.response


def test_tag_added_on_deal(stages, django_capture_on_commit_callbacks):
    WebhookEndpoint.objects.create(url="https://t.test/", events=["tag.added"])
    deal = Deal.objects.create(title="Venda", stage=stages[0])
    tag = Tag.objects.create(name="quente")
    with mock.patch("crm.webhooks.requests.post", return_value=fake_response()) as post:
        with django_capture_on_commit_callbacks(execute=True):
            deal.tags.add(tag)
    payload = json.loads(post.call_args.kwargs["data"])
    assert payload["data"] == {"tag": tag.event_data(), "object": {"type": "deal", "id": deal.id}}
