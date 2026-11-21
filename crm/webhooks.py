"""Webhooks de saída: fila persistida no banco, assinatura HMAC-SHA256 e retry com backoff.

Cada evento vira uma linha em WebhookDelivery por endpoint (depois do commit). O worker
(`python manage.py webhook_worker`) envia as entregas pendentes; falhas são reagendadas
com intervalo crescente até WEBHOOK_MAX_ATTEMPTS. Com WEBHOOKS_SYNC=1 a primeira
tentativa acontece na própria requisição (útil em testes/depuração).
"""

import hashlib
import hmac
import json
import logging
import uuid
from datetime import timedelta

import requests
from django.conf import settings
from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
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
    """Enfileira o evento depois do commit. `data` pode ser dict ou callable."""

    def on_commit():
        from .models import WebhookDelivery, WebhookEndpoint

        endpoints = [ep for ep in WebhookEndpoint.objects.filter(active=True) if event in (ep.events or [])]
        if not endpoints:
            return
        payload = {
            "id": str(uuid.uuid4()),
            "event": event,
            "created_at": timezone.now().isoformat(),
            "data": data() if callable(data) else data,
        }
        body = json.dumps(payload, cls=DjangoJSONEncoder)
        now = timezone.now()
        deliveries = [
            WebhookDelivery.objects.create(
                endpoint=ep, event=event, payload=json.loads(body), body=body, next_attempt_at=now
            )
            for ep in endpoints
        ]
        if settings.WEBHOOKS_SYNC:
            for delivery in deliveries:
                deliver(delivery)

    transaction.on_commit(on_commit)


def retry_delay(attempts):
    """Intervalo até a próxima tentativa: base, 2x, 4x, 8x... (padrão 30 s, 1 min, 2 min...)."""
    return timedelta(seconds=settings.WEBHOOK_RETRY_BASE_SECONDS * 2 ** (attempts - 1))


def deliver(delivery):
    """Faz uma tentativa de entrega e reagenda se falhar."""
    endpoint = delivery.endpoint
    body = delivery.body.encode()
    headers = {
        "Content-Type": "application/json",
        "User-Agent": "simple-crm/0.2",
        "X-SimpleCRM-Event": delivery.event,
        "X-SimpleCRM-Delivery": str(delivery.pk),
        SIGNATURE_HEADER: sign(endpoint.secret, body),
    }
    now = timezone.now()
    delivery.attempts += 1
    delivery.last_attempt_at = now
    delivery.status_code, delivery.response, delivery.success = None, "", False
    try:
        resp = requests.post(endpoint.url, data=body, headers=headers, timeout=settings.WEBHOOK_TIMEOUT)
        delivery.status_code, delivery.response = resp.status_code, resp.text[:2000]
        delivery.success = 200 <= resp.status_code < 300
    except requests.RequestException as exc:
        delivery.response = str(exc)[:2000]
    if delivery.success:
        delivery.next_attempt_at = None
    elif delivery.attempts < settings.WEBHOOK_MAX_ATTEMPTS:
        delivery.next_attempt_at = now + retry_delay(delivery.attempts)
        logger.warning("webhook %s para %s falhou (tentativa %s); nova tentativa em %s",
                       delivery.event, endpoint.url, delivery.attempts, delivery.next_attempt_at)
    else:
        delivery.next_attempt_at = None
        logger.error("webhook %s para %s desistiu após %s tentativas", delivery.event, endpoint.url, delivery.attempts)
    delivery.save()
    return delivery


def process_due(limit=50):
    """Envia as entregas pendentes vencidas. Seguro com vários workers (SKIP LOCKED)."""
    from .models import WebhookDelivery

    sent = 0
    while sent < limit:
        with transaction.atomic():
            delivery = (
                WebhookDelivery.objects.select_for_update(skip_locked=True, of=("self",))
                .select_related("endpoint")
                .filter(success=False, next_attempt_at__lte=timezone.now(), endpoint__active=True)
                .order_by("next_attempt_at")
                .first()
            )
            if delivery is None:
                break
            deliver(delivery)
        sent += 1
    return sent


def schedule_resend(delivery):
    """Reenvio manual: agenda uma nova tentativa para agora (o worker envia em segundos)."""
    delivery.next_attempt_at = timezone.now()
    delivery.save(update_fields=["next_attempt_at"])
    if settings.WEBHOOKS_SYNC:
        deliver(delivery)
