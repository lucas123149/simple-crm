"""Webhooks de saída: assinatura HMAC-SHA256 e envio após o commit.

v0.1: sem fila. O envio roda numa thread simples (ou na mesma thread com
WEBHOOKS_SYNC=1). Se o processo cair no meio, a entrega se perde.
"""

import hashlib
import hmac
import json
import logging
import threading
import uuid

import requests
from django.conf import settings
from django.core.serializers.json import DjangoJSONEncoder
from django.db import connection, transaction
from django.utils import timezone

logger = logging.getLogger(__name__)

EVENTS = ["contact.created", "deal.created", "deal.stage_changed", "deal.won", "deal.lost", "tag.added"]
SIGNATURE_HEADER = "X-SimpleCRM-Signature"


def sign(secret, body):
    digest = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return f"sha256={digest}"


def verify_signature(secret, body, header_value):
    return hmac.compare_digest(sign(secret, body), header_value or "")


def emit(event, data):
    """Agenda o evento para depois do commit. `data` pode ser dict ou callable."""

    def on_commit():
        from .models import WebhookEndpoint

        endpoints = [ep for ep in WebhookEndpoint.objects.filter(active=True) if event in (ep.events or [])]
        if not endpoints:
            return
        payload = {
            "id": str(uuid.uuid4()),
            "event": event,
            "created_at": timezone.now().isoformat(),
            "data": data() if callable(data) else data,
        }
        body = json.dumps(payload, cls=DjangoJSONEncoder).encode()
        if settings.WEBHOOKS_SYNC:
            _deliver_all(endpoints, event, body)
        else:
            threading.Thread(target=_deliver_all_in_thread, args=(endpoints, event, body), daemon=True).start()

    transaction.on_commit(on_commit)


def _deliver_all_in_thread(endpoints, event, body):
    try:
        _deliver_all(endpoints, event, body)
    finally:
        connection.close()


def _deliver_all(endpoints, event, body):
    for endpoint in endpoints:
        deliver(endpoint, event, body)


def deliver(endpoint, event, body):
    from .models import WebhookDelivery

    headers = {
        "Content-Type": "application/json",
        "User-Agent": "simple-crm/0.1",
        "X-SimpleCRM-Event": event,
        SIGNATURE_HEADER: sign(endpoint.secret, body),
    }
    status_code, response_text, success = None, "", False
    try:
        resp = requests.post(endpoint.url, data=body, headers=headers, timeout=settings.WEBHOOK_TIMEOUT)
        status_code, response_text = resp.status_code, resp.text[:2000]
        success = 200 <= resp.status_code < 300
    except requests.RequestException as exc:
        response_text = str(exc)[:2000]
        logger.warning("webhook %s para %s falhou: %s", event, endpoint.url, exc)
    return WebhookDelivery.objects.create(
        endpoint=endpoint,
        event=event,
        payload=json.loads(body),
        status_code=status_code,
        response=response_text,
        success=success,
    )
