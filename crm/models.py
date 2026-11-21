import secrets

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator
from django.db import models, transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.text import slugify
from django.utils.translation import gettext as _

from .phone import is_e164, normalize_phone
from .roles import PERMISSIONS as ROLE_PERMISSIONS
from .webhooks import EVENTS, emit


class Role(models.Model):
    """Sem tabela: só carrega as 4 permissões de papel (veja crm/roles.py)."""

    class Meta:
        managed = False
        default_permissions = ()
        permissions = ROLE_PERMISSIONS
        verbose_name = "papel"
        verbose_name_plural = "papéis"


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


class Campaign(models.Model):
    """Código de campanha para atribuição (sem desconto nem checkout).

    Lead = negócio criado pela captura pública com este código; max_uses limita esses leads.
    """

    code = models.SlugField("código", max_length=50, unique=True)
    name = models.CharField("nome", max_length=120)
    description = models.TextField("descrição", blank=True, default="")
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="campaigns", verbose_name="responsável pelos leads",
    )
    source = models.ForeignKey(
        Source, on_delete=models.SET_NULL, null=True, blank=True, related_name="campaigns", verbose_name="origem"
    )
    valid_from = models.DateField("válida a partir de", null=True, blank=True)
    valid_until = models.DateField("válida até", null=True, blank=True)
    max_uses = models.PositiveIntegerField("máximo de leads", null=True, blank=True)
    active = models.BooleanField("ativa", default=True)
    created_at = models.DateTimeField("criada em", auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        verbose_name = "campanha"

    def __str__(self):
        return self.code

    def save(self, *args, **kwargs):
        self.code = slugify(self.code)
        super().save(*args, **kwargs)

    def is_open(self, today=None):
        """Ativa e dentro do período (datas inclusivas, no fuso do servidor)."""
        today = today or timezone.localdate()
        return (
            self.active
            and (self.valid_from is None or self.valid_from <= today)
            and (self.valid_until is None or today <= self.valid_until)
        )

    def public_leads(self):
        return Deal.objects.filter(campaign=self, activities__channel=PUBLIC_LEAD_CHANNEL).distinct()


PUBLIC_LEAD_CHANNEL = "public_form"


class CampaignVisit(models.Model):
    """Visita única por dia: guarda só o hash SHA-256 (com salt) do IP + dia, nunca o IP."""

    campaign = models.ForeignKey(Campaign, on_delete=models.CASCADE, related_name="page_visits")
    day = models.DateField("dia")
    visitor_hash = models.CharField("hash do visitante", max_length=64)

    class Meta:
        verbose_name = "visita de campanha"
        constraints = [
            models.UniqueConstraint(fields=["campaign", "day", "visitor_hash"], name="uniq_campaign_visit_per_day"),
        ]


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
            raise ValidationError({"phone": _("Use o formato E.164, ex.: +5511999990000.")})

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


class FormField(models.Model):
    """Campo do formulário padrão de um funil. As respostas ficam em Deal.form_data[key]."""

    class Type(models.TextChoices):
        TEXT = "text", "texto"
        NUMBER = "number", "número"
        DATE = "date", "data"
        SELECT = "select", "seleção"
        BOOL = "bool", "sim/não"

    pipeline = models.ForeignKey(Pipeline, on_delete=models.CASCADE, related_name="form_fields", verbose_name="funil")
    label = models.CharField("rótulo", max_length=100)
    key = models.SlugField("chave", max_length=50, editable=False)
    type = models.CharField("tipo", max_length=10, choices=Type.choices, default=Type.TEXT)
    options = models.TextField("opções", blank=True, default="", help_text="Para seleção: uma opção por linha.")
    required = models.BooleanField("obrigatório", default=True)
    order = models.PositiveIntegerField("ordem", default=0)

    class Meta:
        ordering = ["pipeline_id", "order", "id"]
        verbose_name = "campo do formulário"
        verbose_name_plural = "campos do formulário"
        constraints = [models.UniqueConstraint(fields=["pipeline", "key"], name="uniq_formfield_key")]

    def __str__(self):
        return self.label

    def option_list(self):
        return [line.strip() for line in self.options.splitlines() if line.strip()]

    def clean(self):
        if self.type == self.Type.SELECT and not self.option_list():
            raise ValidationError({"options": _("Informe ao menos uma opção (uma por linha).")})

    def save(self, *args, **kwargs):
        # A chave nasce do rótulo e não muda depois, para não perder as respostas já salvas.
        if not self.key:
            base = slugify(self.label).replace("-", "_")[:40] or "campo"
            key, n = base, 2
            while FormField.objects.filter(pipeline_id=self.pipeline_id, key=key).exists():
                key, n = f"{base}_{n}", n + 1
            self.key = key
        super().save(*args, **kwargs)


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
    form_data = models.JSONField("formulário do funil", default=dict, blank=True)
    campaign = models.ForeignKey(
        Campaign, on_delete=models.SET_NULL, null=True, blank=True, related_name="deals", verbose_name="campanha"
    )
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
            raise ValidationError({"phone": _("Use o formato E.164, ex.: +5511999990000.")})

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
            raise ValidationError(_("O negócio já está fechado."))
        if not self.stage.allows_won:
            raise ValidationError(_("A etapa \"%(stage)s\" não permite marcar ganho.") % {"stage": self.stage.name})
        from .pipeline_form import error_message

        if problem := error_message(self.pipeline, self.form_data):
            raise ValidationError(problem)
        self._set_status(self.Status.WON, actor, "Marcado como ganho")

    def mark_lost(self, reason, actor=None):
        reason = (reason or "").strip()
        if self.status != self.Status.OPEN:
            raise ValidationError(_("O negócio já está fechado."))
        if not self.stage.allows_lost:
            raise ValidationError(_("A etapa \"%(stage)s\" não permite marcar perda.") % {"stage": self.stage.name})
        if not reason:
            raise ValidationError(_("Informe o motivo da perda."))
        self._set_status(self.Status.LOST, actor, f"Marcado como perdido: {reason}", reason[:255])

    def reopen(self, actor=None):
        if self.status == self.Status.OPEN:
            raise ValidationError(_("O negócio já está em andamento."))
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
            "form_data": self.form_data,
            "campaign": self.campaign.code if self.campaign_id else None,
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


AVATAR_TYPES = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}


def validate_avatar(file):
    """Foto de perfil: só JPEG/PNG/WebP e até AVATAR_MAX_MB."""
    max_mb = settings.AVATAR_MAX_MB
    if file.size > max_mb * 1024 * 1024:
        raise ValidationError(_("A foto pode ter no máximo %(max)s MB.") % {"max": max_mb})
    image = getattr(file, "image", None)  # preenchido pelo ImageField (Pillow) no upload
    if image is not None and image.format not in AVATAR_TYPES:
        raise ValidationError(_("Use uma imagem JPEG, PNG ou WebP."))


def avatar_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    return f"avatars/{instance.user_id}-{secrets.token_hex(4)}.{ext}"


class Profile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    avatar = models.ImageField(
        "foto", upload_to=avatar_path, blank=True,
        validators=[FileExtensionValidator(["jpg", "jpeg", "png", "webp"]), validate_avatar],
    )
    # O front marca quando o usuário já viu o tour de boas-vindas.
    tour_seen = models.BooleanField("já viu o tour", default=False)
    # Supervisor direto (equipe). Só organiza relatórios/painel (filtro team); não muda permissões.
    supervisor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="team_profiles", verbose_name="supervisor",
    )

    class Meta:
        verbose_name = "perfil"

    def __str__(self):
        return f"Perfil de {self.user}"

    def supervisor_error(self, supervisor_id):
        """Mensagem de erro se o supervisor criaria um ciclo (o próprio usuário ou alguém da equipe dele)."""
        if supervisor_id == self.user_id:
            return _("Um usuário não pode ser supervisor de si mesmo.")
        seen = set()
        current = supervisor_id
        while current is not None and current not in seen:
            if current == self.user_id:
                return _("Esse supervisor está abaixo deste usuário na equipe (ciclo).")
            seen.add(current)
            current = Profile.objects.filter(user_id=current).values_list("supervisor_id", flat=True).first()
        return None


class SavedView(models.Model):
    """Filtro salvo do usuário (kanban ou relatório): a querystring como o front montou."""

    class Scope(models.TextChoices):
        BOARD = "board", "kanban"
        REPORT = "report", "relatório"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved_views")
    name = models.CharField("nome", max_length=80)
    scope = models.CharField("tela", max_length=10, choices=Scope.choices)
    query = models.CharField("querystring", max_length=2000, blank=True, default="")
    position = models.PositiveIntegerField("posição", default=0)
    created_at = models.DateTimeField("criado em", auto_now_add=True)

    class Meta:
        ordering = ["scope", "position", "id"]
        verbose_name = "filtro salvo"
        verbose_name_plural = "filtros salvos"

    def __str__(self):
        return self.name


class EmailSettings(models.Model):
    """Conexão de e-mail da instalação (linha única, pk=1). A senha fica criptografada."""

    class Backend(models.TextChoices):
        SMTP = "smtp", "SMTP"
        CONSOLE = "console", "console (só mostra no log)"

    class Security(models.TextChoices):
        NONE = "none", "nenhuma"
        TLS = "tls", "STARTTLS"
        SSL = "ssl", "SSL/TLS"

    enabled = models.BooleanField("habilitado", default=False)
    backend = models.CharField("backend", max_length=10, choices=Backend.choices, default=Backend.SMTP)
    host = models.CharField("servidor SMTP", max_length=255, blank=True, default="")
    port = models.PositiveIntegerField("porta", default=587)
    username = models.CharField("usuário", max_length=255, blank=True, default="")
    password_encrypted = models.TextField("senha (criptografada)", blank=True, default="", editable=False)
    security = models.CharField("segurança", max_length=4, choices=Security.choices, default=Security.TLS)
    from_email = models.EmailField("e-mail do remetente", blank=True, default="")
    from_name = models.CharField("nome do remetente", max_length=100, blank=True, default="")
    updated_at = models.DateTimeField("atualizado em", auto_now=True)

    class Meta:
        verbose_name = "configuração de e-mail"

    def __str__(self):
        return "Configuração de e-mail"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        return cls.objects.get_or_create(pk=1)[0]

    @property
    def has_password(self):
        return bool(self.password_encrypted)

    @classmethod
    def required_errors(cls, enabled, backend, host, from_email):
        """Para habilitar: servidor (no SMTP) e remetente. Usado pela tela e pela API."""
        errors = {}
        if enabled:
            if backend == cls.Backend.SMTP and not host:
                errors["host"] = [_("Informe o servidor SMTP para habilitar o envio.")]
            if not from_email:
                errors["from_email"] = [_("Informe o e-mail do remetente para habilitar o envio.")]
        return errors

    def clean(self):
        if errors := self.required_errors(self.enabled, self.backend, self.host, self.from_email):
            raise ValidationError(errors)

    def set_password(self, raw):
        from .crypto import encrypt

        self.password_encrypted = encrypt(raw or "")

    def get_password(self):
        from .crypto import decrypt

        return decrypt(self.password_encrypted)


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
            raise ValidationError({"events": _("Eventos desconhecidos: %(events)s.") % {"events": ", ".join(sorted(unknown))}})


class WebhookDelivery(models.Model):
    endpoint = models.ForeignKey(
        WebhookEndpoint, on_delete=models.CASCADE, related_name="deliveries", verbose_name="webhook"
    )
    event = models.CharField("evento", max_length=50)
    payload = models.JSONField("payload")
    # Corpo exato que é assinado e enviado (o JSONB do Postgres não preserva a ordem das chaves).
    body = models.TextField("corpo", blank=True, default="")
    status_code = models.PositiveIntegerField("status HTTP", null=True, blank=True)
    response = models.TextField("resposta", blank=True, default="")
    success = models.BooleanField("sucesso", default=False)
    attempts = models.PositiveIntegerField("tentativas", default=0)
    next_attempt_at = models.DateTimeField("próxima tentativa", null=True, blank=True, db_index=True)
    last_attempt_at = models.DateTimeField("última tentativa", null=True, blank=True)
    created_at = models.DateTimeField("criado em", auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        verbose_name = "entrega de webhook"
        verbose_name_plural = "entregas de webhook"

    @property
    def state(self):
        if self.success:
            return "entregue"
        return "pendente" if self.next_attempt_at else "falhou"
