"""Entrada de mensagens vindas de outros sistemas (ex.: simple-whatsapp-api)."""

from django.db import IntegrityError, transaction

from .models import Activity, Contact
from .phone import normalize_phone


def ingest_message(data):
    """Acha/cria o contato pelo telefone e registra a mensagem.

    Idempotente por (channel, external_id). Retorna (activity, created, contact_created).
    """
    channel = data.get("channel") or "whatsapp"
    external_id = data.get("external_id") or ""
    if external_id:
        existing = Activity.objects.filter(channel=channel, external_id=external_id).select_related("contact").first()
        if existing:
            return existing, False, False

    phone = normalize_phone(data["from"])
    try:
        with transaction.atomic():
            contact, contact_created = Contact.objects.get_or_create(
                phone=phone, defaults={"name": data.get("name") or phone}
            )
            activity = Activity.objects.create(
                contact=contact,
                kind=Activity.Kind.MESSAGE_IN,
                channel=channel,
                external_id=external_id,
                text=data.get("text") or "",
                payload=data.get("raw_payload") or {},
            )
    except IntegrityError:
        # Corrida com outra requisição igual: devolve a que ganhou.
        existing = Activity.objects.filter(channel=channel, external_id=external_id).first()
        if existing is None:
            raise
        return existing, False, False
    return activity, True, contact_created
