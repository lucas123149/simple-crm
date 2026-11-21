import secrets

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models, transaction
from django.db.models import Q
from django.utils import timezone

from .phone import is_e164, normalize_phone
from .webhooks import EVENTS, emit


class Tag(models.Model):
    name = models.CharField("nome", max_length=50, unique=True)
    color = models.CharField("cor", max_length=7, default="#64748b")

    class Meta:
        ordering = ["name"]
        verbose_name = "tag"

    def __str__(self):
        return self.name

    def event_data(self):
        return {"id": self.id, "name": self.name, "color": self.color}


class Source(models.Model):
    """Origem do lead (Instagram, indicação, site...)."""

    name = models.CharField("nome", max_length=80, unique=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "origem"
        verbose_name_plural = "origens"

    def __str__(self):
        return self.name


class Contact(models.Model):
    name = models.CharField("nome", max_length=200)
    phone = models.CharField("telefone (E.164)", max_length=20, blank=True, default="")
    email = models.EmailField("e-mail", blank=True, default="")
    company = models.CharField("empresa", max_length=200, blank=True, default="")
    notes = models.TextField("notas", blank=True, default="")
    tags = models.ManyToManyField(Tag, blank=True, related_name="contacts")
    created_at = models.DateTimeField("criado em", auto_now_add=True)
    updated_at = models.DateTimeField("atualizado em", auto_now=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "contato"
        constraints = [
            models.UniqueConstraint(fields=["phone"], condition=~Q(phone=""), name="uniq_contact_phone"),
        ]

    def __str__(self):
        return self.name

    def clean(self):
        self.phone = normalize_phone(self.phone)
        if self.phone and not is_e164(self.phone):
            raise ValidationError({"phone": "Use o formato E.164, ex.: +5511999990000."})

    def save(self, *args, **kwargs):
        self.phone = normalize_phone(self.phone)
        adding = self._state.adding
        super().save(*args, **kwargs)
        if adding:
            emit("contact.created", self.event_data)

    def event_data(self):
        return {
            "id": self.id,
            "name": self.name,
            "phone": self.phone,
            "email": self.email,
            "company": self.company,
            "tags": [t.name for t in self.tags.all()],
        }


class Pipeline(models.Model):
    name = models.CharField("nome", max_length=100)
    created_at = models.DateTimeField("criado em", auto_now_add=True)

    class Meta:
        ordering = ["id"]
        verbose_name = "funil"
        verbose_name_plural = "funis"

    def __str__(self):
        return self.name


class Stage(models.Model):
    pipeline = models.ForeignKey(Pipeline, on_delete=models.CASCADE, related_name="stages", verbose_name="funil")
    name = models.CharField("nome", max_length=100)
    order = models.PositiveIntegerField("ordem", default=0)
    color = models.CharField("cor", max_length=7, default="#94a3b8")
    allows_won = models.BooleanField("permite ganho", default=False)
    allows_lost = models.BooleanField("permite perda", default=False)

    class Meta:
        ordering = ["pipeline_id", "order", "id"]
        verbose_name = "etapa"

    def __str__(self):
        return f"{self.pipeline.name} / {self.name}"

    def event_data(self):
        return {"id": self.id, "name": self.name, "allows_won": self.allows_won, "allows_lost": self.allows_lost}


class Deal(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "em andamento"
        WON = "won", "ganho"
        LOST = "lost", "perdido"

    title = models.CharField("título", max_length=200)
    contact = models.ForeignKey(
        Contact, on_delete=models.SET_NULL, null=True, blank=True, related_name="deals", verbose_name="contato"
    )
    # Sempre igual a stage.pipeline (preenchido no save); existe para filtrar rápido.
    pipeline = models.ForeignKey(
        Pipeline, on_delete=models.CASCADE, related_name="deals", editable=False, verbose_name="funil"
    )
    stage = models.ForeignKey(Stage, on_delete=models.PROTECT, related_name="deals", verbose_name="etapa")
    source = models.ForeignKey(
        Source, on_delete=models.SET_NULL, null=True, blank=True, related_name="deals", verbose_name="origem"
    )
    phone = models.CharField("telefone principal (E.164)", max_length=20, blank=True, default="")
    email = models.EmailField("e-mail principal", blank=True, default="")
    value = models.DecimalField("valor da venda", max_digits=12, decimal_places=2, default=0, blank=True)
    recurring_value = models.DecimalField(
        "valor recorrente (mensal)", max_digits=12, decimal_places=2, default=0, blank=True
    )
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, verbose_name="responsável"
    )
    tags = models.ManyToManyField(Tag, blank=True, related_name="deals")
    status = models.CharField("status", max_length=4, choices=Status.choices, default=Status.OPEN)
    closed_at = models.DateTimeField("fechado em", null=True, blank=True)
    lost_reason = models.CharField("motivo da perda", max_length=255, blank=True, default="")
    created_at = models.DateTimeField("criado em", auto_now_add=True)
    updated_at = models.DateTimeField("atualizado em", auto_now=True)

    class Meta:
        ordering = ["-updated_at", "-id"]
        verbose_name = "negócio"

    def __str__(self):
        return self.title

    def clean(self):
        self.phone = normalize_phone(self.phone)
        if self.phone and not is_e164(self.phone):
            raise ValidationError({"phone": "Use o formato E.164, ex.: +5511999990000."})

    @classmethod
    def from_db(cls, db, field_names, values):
        instance = super().from_db(db, field_names, values)
        instance._loaded_stage_id = instance.__dict__.get("stage_id")
        return instance

    def save(self, *args, **kwargs):
        """Mudança de etapa gera Activity e o evento deal.stage_changed.

        Quem moveu pode ser informado em `deal._actor` antes de salvar.
        """
        adding = self._state.adding
        self.phone = normalize_phone(self.phone)
        self.pipeline_id = self.stage.pipeline_id
        old_stage_id = getattr(self, "_loaded_stage_id", None)
        changed = not adding and old_stage_id is not None and old_stage_id != self.stage_id
        with transaction.atomic():
            super().save(*args, **kwargs)
            if changed:
                old_stage = Stage.objects.get(pk=old_stage_id)
                new_stage = self.stage
                Activity.objects.create(
                    deal=self,
                    contact=self.contact,
                    kind=Activity.Kind.STAGE_CHANGE,
                    text=f"{old_stage.name} → {new_stage.name}",
                    payload={"from_stage": old_stage.event_data(), "to_stage": new_stage.event_data()},
                    author=getattr(self, "_actor", None),
                )
        self._loaded_stage_id = self.stage_id
        if adding:
            emit("deal.created", self.event_data)
        if changed:
            emit(
                "deal.stage_changed",
                lambda: {
                    "deal": self.event_data(),
                    "from_stage": old_stage.event_data(),
                    "to_stage": new_stage.event_data(),
                },
            )

    def _set_status(self, status, actor, text, reason=""):
        self.status = status
        self.lost_reason = reason
        self.closed_at = None if status == self.Status.OPEN else timezone.now()
        with transaction.atomic():
            self.save(update_fields=["status", "lost_reason", "closed_at", "updated_at"])
            Activity.objects.create(
                deal=self, contact=self.contact, kind=Activity.Kind.STATUS_CHANGE, text=text, author=actor,
                payload={"status": status, "lost_reason": reason},
            )
        if status != self.Status.OPEN:
            emit(f"deal.{status}", self.event_data)

    def mark_won(self, actor=None):
        if self.status != self.Status.OPEN:
            raise ValidationError("O negócio já está fechado.")
        if not self.stage.allows_won:
            raise ValidationError(f"A etapa \"{self.stage.name}\" não permite marcar ganho.")
        self._set_status(self.Status.WON, actor, "Marcado como ganho")

    def mark_lost(self, reason, actor=None):
        reason = (reason or "").strip()
        if self.status != self.Status.OPEN:
            raise ValidationError("O negócio já está fechado.")
        if not self.stage.allows_lost:
            raise ValidationError(f"A etapa \"{self.stage.name}\" não permite marcar perda.")
        if not reason:
            raise ValidationError("Informe o motivo da perda.")
        self._set_status(self.Status.LOST, actor, f"Marcado como perdido: {reason}", reason[:255])

    def reopen(self, actor=None):
        if self.status == self.Status.OPEN:
            raise ValidationError("O negócio já está em andamento.")
        self._set_status(self.Status.OPEN, actor, "Negócio reaberto")

    def event_data(self):
        return {
            "id": self.id,
            "title": self.title,
            "status": self.status,
            "closed_at": self.closed_at.isoformat() if self.closed_at else None,
            "lost_reason": self.lost_reason,
            "value": str(self.value),
            "recurring_value": str(self.recurring_value),
            "source": self.source.name if self.source else None,
            "phone": self.phone,
            "email": self.email,
            "pipeline": {"id": self.pipeline_id, "name": self.pipeline.name},
            "stage": self.stage.event_data(),
            "contact": self.contact.event_data() if self.contact else None,
            "owner": self.owner.get_username() if self.owner else None,
            "tags": [t.name for t in self.tags.all()],
        }


class Activity(models.Model):
    class Kind(models.TextChoices):
        NOTE = "note", "nota"
        STAGE_CHANGE = "stage_change", "mudança de etapa"
        STATUS_CHANGE = "status_change", "ganho/perda"
        MESSAGE_IN = "message_in", "mensagem de entrada"
        MESSAGE_OUT = "message_out", "mensagem de saída"

    contact = models.ForeignKey(
        Contact, on_delete=models.CASCADE, null=True, blank=True, related_name="activities", verbose_name="contato"
    )
    deal = models.ForeignKey(
        Deal, on_delete=models.CASCADE, null=True, blank=True, related_name="activities", verbose_name="negócio"
    )
    kind = models.CharField("tipo", max_length=20, choices=Kind.choices, default=Kind.NOTE)
    text = models.TextField("texto", blank=True, default="")
    payload = models.JSONField("payload", default=dict, blank=True)
    channel = models.CharField("canal", max_length=30, blank=True, default="")
    external_id = models.CharField("ID externo", max_length=200, blank=True, default="")
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, verbose_name="autor"
    )
    created_at = models.DateTimeField("criado em", auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        verbose_name = "atividade"
        constraints = [
            models.UniqueConstraint(
                fields=["channel", "external_id"], condition=~Q(external_id=""), name="uniq_activity_external_id"
            ),
        ]

    def __str__(self):
        return f"{self.get_kind_display()}: {self.text[:50]}"


def new_secret():
    return secrets.token_hex(32)


class WebhookEndpoint(models.Model):
    url = models.URLField("URL", max_length=500)
    events = models.JSONField("eventos", default=list, help_text="Lista de eventos assinados.")
    secret = models.CharField("segredo HMAC", max_length=128, default=new_secret)
    active = models.BooleanField("ativo", default=True)
    description = models.CharField("descrição", max_length=200, blank=True, default="")
    created_at = models.DateTimeField("criado em", auto_now_add=True)

    class Meta:
        verbose_name = "webhook"

    def __str__(self):
        return self.description or self.url

    def clean(self):
        unknown = set(self.events or []) - set(EVENTS)
        if unknown:
            raise ValidationError({"events": f"Eventos desconhecidos: {', '.join(sorted(unknown))}"})


class WebhookDelivery(models.Model):
    endpoint = models.ForeignKey(
        WebhookEndpoint, on_delete=models.CASCADE, related_name="deliveries", verbose_name="webhook"
    )
    event = models.CharField("evento", max_length=50)
    payload = models.JSONField("payload")
    status_code = models.PositiveIntegerField("status HTTP", null=True, blank=True)
    response = models.TextField("resposta", blank=True, default="")
    success = models.BooleanField("sucesso", default=False)
    created_at = models.DateTimeField("criado em", auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "entrega de webhook"
        verbose_name_plural = "entregas de webhook"
