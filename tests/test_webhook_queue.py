import json
from datetime import timedelta
from unittest import mock

import pytest
import requests
from django.core.management import call_command
from django.utils import timezone

from crm.models import Contact, WebhookDelivery, WebhookEndpoint
from crm.webhooks import process_due, verify_signature

pytestmark = pytest.mark.django_db
POST = "crm.webhooks.requests.post"


def ok(status=200):
    return mock.Mock(status_code=status, text="ok")


@pytest.fixture
def queued(settings, django_capture_on_commit_callbacks):
    """Evento enfileirado sem envio imediato (como em produção, com o worker)."""
    settings.WEBHOOKS_SYNC = False
    endpoint = WebhookEndpoint.objects.create(url="https://h.test/", events=["contact.created"])
    with mock.patch(POST) as post:
        with django_capture_on_commit_callbacks(execute=True):
            Contact.objects.create(name="Fila")
    post.assert_not_called()
    return endpoint, WebhookDelivery.objects.get()


def test_event_is_queued_and_worker_sends_it(queued):
    endpoint, delivery = queued
    assert delivery.state == "pendente" and delivery.attempts == 0
    with mock.patch(POST, return_value=ok()) as post:
        assert process_due() == 1
    delivery.refresh_from_db()
    assert delivery.success and delivery.attempts == 1 and delivery.next_attempt_at is None
    body = post.call_args.kwargs["data"]
    assert body == delivery.body.encode()
    assert verify_signature(endpoint.secret, body, post.call_args.kwargs["headers"]["X-SimpleCRM-Signature"])
    assert json.loads(body)["event"] == "contact.created"
    with mock.patch(POST) as post:
        assert process_due() == 0


def test_retry_with_backoff_then_give_up(queued, settings):
    settings.WEBHOOK_MAX_ATTEMPTS = 3
    settings.WEBHOOK_RETRY_BASE_SECONDS = 30
    _, delivery = queued
    delays = []
    with mock.patch(POST, side_effect=requests.ConnectionError("recusado")):
        for _ in range(3):
            WebhookDelivery.objects.filter(pk=delivery.pk, next_attempt_at__isnull=False).update(
                next_attempt_at=timezone.now() - timedelta(seconds=1)
            )
            before = timezone.now()
            process_due()
            delivery.refresh_from_db()
            if delivery.next_attempt_at:
                delays.append(round((delivery.next_attempt_at - before).total_seconds()))
    assert delays == [30, 60]  # 30 s, depois 60 s
    assert delivery.attempts == 3 and delivery.state == "falhou" and "recusado" in delivery.response


def test_not_due_yet_is_skipped(queued):
    _, delivery = queued
    WebhookDelivery.objects.filter(pk=delivery.pk).update(next_attempt_at=timezone.now() + timedelta(minutes=5))
    with mock.patch(POST) as post:
        assert process_due() == 0
    post.assert_not_called()


def test_server_error_is_retried(queued):
    _, delivery = queued
    with mock.patch(POST, return_value=ok(500)):
        process_due()
    delivery.refresh_from_db()
    assert not delivery.success and delivery.status_code == 500 and delivery.state == "pendente"


def test_worker_command_once(queued):
    with mock.patch(POST, return_value=ok()):
        call_command("webhook_worker", "--once")
    assert WebhookDelivery.objects.get().success


def test_resend_from_ui_requires_permission(queued, client, user, manager):
    _, delivery = queued
    WebhookDelivery.objects.filter(pk=delivery.pk).update(next_attempt_at=None, attempts=6)
    client.force_login(user)
    assert client.post(f"/config/webhooks/entregas/{delivery.id}/reenviar/").status_code == 403
    assert client.get("/config/webhooks/").status_code == 403

    client.force_login(manager)
    page = client.get("/config/webhooks/").content.decode()
    assert "Reenviar" in page and "h.test" in page
    assert client.post(f"/config/webhooks/entregas/{delivery.id}/reenviar/").status_code == 302
    delivery.refresh_from_db()
    assert delivery.state == "pendente"
    with mock.patch(POST, return_value=ok()):
        process_due()
    delivery.refresh_from_db()
    assert delivery.success and delivery.attempts == 7


def test_manager_creates_webhook_in_ui(client, manager):
    client.force_login(manager)
    resp = client.post(
        "/config/webhooks/",
        {"url": "https://exemplo.test/hook", "description": "n8n", "events": ["deal.won", "deal.lost"], "secret": "s3", "active": "on"},
    )
    assert resp.status_code == 302
    endpoint = WebhookEndpoint.objects.get()
    assert endpoint.events == ["deal.won", "deal.lost"] and endpoint.active
