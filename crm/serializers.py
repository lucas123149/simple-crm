from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.translation import gettext as _
from rest_framework import serializers

from django.utils.text import slugify

from .models import (
    Activity,
    Campaign,
    Contact,
    Deal,
    FormField,
    Pipeline,
    Source,
    Stage,
    Tag,
    WebhookDelivery,
    WebhookEndpoint,
)
from .phone import is_e164, normalize_phone
from .pipeline_form import validate_form_data
from .roles import can_assign_owner


class TagNamesField(serializers.SlugRelatedField):
    """Tags por nome; nomes novos são criados na hora (facilita integrações)."""

    def __init__(self, **kwargs):
        super().__init__(slug_field="name", queryset=Tag.objects.all(), **kwargs)

    def to_internal_value(self, data):
        name = str(data).strip()
        if not name:
            raise serializers.ValidationError(_("Nome de tag vazio."))
        return Tag.objects.get_or_create(name=name[:50])[0]


class SourceNameField(serializers.SlugRelatedField):
    """Origem por nome; um nome novo é criado na hora, como as tags."""

    def __init__(self, **kwargs):
        super().__init__(slug_field="name", queryset=Source.objects.all(), **kwargs)

    def to_internal_value(self, data):
        name = str(data).strip()
        if not name:
            raise serializers.ValidationError(_("Nome de origem vazio."))
        return Source.objects.get_or_create(name=name[:80])[0]


class CampaignField(serializers.SlugRelatedField):
    """Campanha do negócio: escreve o código (ou null), lê {id, code, name}."""

    def __init__(self, **kwargs):
        super().__init__(slug_field="code", queryset=Campaign.objects.all(), **kwargs)

    def to_internal_value(self, data):
        return super().to_internal_value(slugify(str(data)))

    def to_representation(self, campaign):
        return {"id": campaign.id, "code": campaign.code, "name": campaign.name}


class CampaignSerializer(serializers.ModelSerializer):
    code = serializers.CharField(max_length=50, help_text="Normalizado: minúsculas, números e hífens")
    visits = serializers.SerializerMethodField(help_text="Visitas únicas por dia (IP)")
    leads = serializers.SerializerMethodField(help_text="Negócios criados pela captura pública")
    won = serializers.SerializerMethodField(help_text="Negócios ganhos com esta campanha")

    class Meta:
        model = Campaign
        fields = [
            "id", "code", "name", "description", "owner", "source", "valid_from", "valid_until", "max_uses",
            "active", "created_at", "visits", "leads", "won",
        ]
        read_only_fields = ["created_at"]

    def validate_code(self, value):
        code = slugify(value)
        if not code:
            raise serializers.ValidationError(_("Use letras, números ou hífens no código."))
        qs = Campaign.objects.filter(code=code)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(_("Já existe uma campanha com este código."))
        return code

    def validate(self, attrs):
        start = attrs.get("valid_from", getattr(self.instance, "valid_from", None))
        end = attrs.get("valid_until", getattr(self.instance, "valid_until", None))
        if start and end and end < start:
            raise serializers.ValidationError({"valid_until": [_("A data final não pode ser antes da inicial.")]})
        return attrs

    # Anotados no queryset do CampaignViewSet (sem N+1); recém-criada = 0.
    def get_visits(self, campaign) -> int:
        return getattr(campaign, "visits", 0)

    def get_leads(self, campaign) -> int:
        return getattr(campaign, "leads", 0)

    def get_won(self, campaign) -> int:
        return getattr(campaign, "won", 0)


class SourceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Source
        fields = ["id", "name"]


class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "name", "color"]


class ContactSerializer(serializers.ModelSerializer):
    tags = TagNamesField(many=True, required=False)

    class Meta:
        model = Contact
        fields = ["id", "name", "phone", "email", "company", "notes", "tags", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]

    def validate_phone(self, value):
        phone = normalize_phone(value)
        if not phone:
            return ""
        if not is_e164(phone):
            raise serializers.ValidationError(_("Use o formato E.164, ex.: +5511999990000."))
        qs = Contact.objects.filter(phone=phone)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(_("Já existe um contato com este telefone."))
        return phone


class StageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Stage
        fields = ["id", "pipeline", "name", "order", "color", "allows_won", "allows_lost"]


class FormFieldSerializer(serializers.ModelSerializer):
    """Campo do formulário do funil. `options` (só para tipo select) é uma lista de textos."""

    options = serializers.ListField(child=serializers.CharField(max_length=100), required=False)

    class Meta:
        model = FormField
        fields = ["id", "pipeline", "key", "label", "type", "options", "required", "order"]
        read_only_fields = ["key"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["options"] = instance.option_list()
        return data

    def validate_options(self, value):
        return "\n".join(o.strip() for o in value if o.strip())

    def validate(self, attrs):
        if self.instance and "pipeline" in attrs and attrs["pipeline"] != self.instance.pipeline:
            raise serializers.ValidationError({"pipeline": _("Não é possível mudar o funil de um campo.")})
        field_type = attrs.get("type", getattr(self.instance, "type", FormField.Type.TEXT))
        options = attrs.get("options", getattr(self.instance, "options", ""))
        if field_type == FormField.Type.SELECT and not options:
            raise serializers.ValidationError({"options": _("Informe ao menos uma opção para o tipo seleção.")})
        return attrs


class PipelineSerializer(serializers.ModelSerializer):
    stages = StageSerializer(many=True, read_only=True)
    form_fields = FormFieldSerializer(many=True, read_only=True)

    class Meta:
        model = Pipeline
        fields = ["id", "name", "stages", "form_fields", "created_at"]
        read_only_fields = ["created_at"]


def avatar_url(user):
    profile = getattr(user, "profile", None) if user else None
    return profile.avatar.url if profile and profile.avatar else None


def user_ref(user):
    return {"id": user.pk, "name": user.get_full_name() or user.get_username()} if user else None


def duplicate_contact_q():
    """Outro contato com o mesmo telefone (E.164) ou o mesmo e-mail (sem diferenciar maiúsculas)."""
    from django.db.models import Exists, OuterRef, Q

    same = (Q(phone=OuterRef("contact__phone")) & ~Q(phone="")) | (
        Q(email__iexact=OuterRef("contact__email")) & ~Q(email="")
    )
    return Exists(Contact.objects.filter(same).exclude(pk=OuterRef("contact_id")))


def with_duplicate_flag(qs):
    return qs.annotate(duplicate_contact=duplicate_contact_q())


class DealSerializer(serializers.ModelSerializer):
    tags = TagNamesField(many=True, required=False)
    campaign = CampaignField(required=False, allow_null=True, help_text="Código da campanha; lido como {id, code, name}")
    source = SourceNameField(required=False, allow_null=True, help_text="Nome da origem; criada se não existir")
    contact_name = serializers.CharField(source="contact.name", read_only=True, default=None)
    owner_name = serializers.SerializerMethodField()
    owner_avatar = serializers.SerializerMethodField()
    duplicate_contact = serializers.SerializerMethodField(
        help_text="Outro contato tem o mesmo telefone ou e-mail do contato deste negócio"
    )

    class Meta:
        model = Deal
        fields = [
            "id", "title", "contact", "contact_name", "pipeline", "stage", "status", "closed_at", "lost_reason",
            "source", "phone", "email", "value", "recurring_value", "owner", "owner_name", "owner_avatar",
            "tags", "form_data", "campaign", "duplicate_contact", "created_at", "updated_at",
        ]
        read_only_fields = ["pipeline", "status", "closed_at", "lost_reason", "created_at", "updated_at"]

    def get_owner_name(self, deal) -> str | None:
        return (deal.owner.get_full_name() or deal.owner.get_username()) if deal.owner else None

    def get_owner_avatar(self, deal) -> str | None:
        return avatar_url(deal.owner)

    def get_duplicate_contact(self, deal) -> bool:
        if hasattr(deal, "duplicate_contact"):  # anotado nas listas (sem N+1)
            return deal.duplicate_contact
        if not deal.contact_id:
            return False
        return Deal.objects.filter(pk=deal.pk).annotate(d=duplicate_contact_q()).values_list("d", flat=True).first()

    def validate_owner(self, owner):
        """Quem não é Supervisor/Configurador só pode ser o responsável (sem dono na criação = ele)."""
        request = self.context.get("request")
        if request is None or can_assign_owner(request.user) or owner == request.user:
            return owner
        if owner is None and self.instance is None:
            return request.user
        raise serializers.ValidationError(_("Você só pode atribuir negócios a si mesmo."))

    def validate_phone(self, value):
        phone = normalize_phone(value)
        if phone and not is_e164(phone):
            raise serializers.ValidationError(_("Use o formato E.164, ex.: +5511999990000."))
        return phone

    def validate(self, attrs):
        """Todo negócio precisa ter o formulário do funil preenchido (campos obrigatórios)."""
        stage = attrs.get("stage") or getattr(self.instance, "stage", None)
        if stage is None:
            return attrs
        data = dict(getattr(self.instance, "form_data", None) or {})
        if isinstance(attrs.get("form_data"), dict):
            data.update(attrs["form_data"])  # PATCH parcial: mescla com as respostas existentes
        elif "form_data" in attrs:
            data = attrs["form_data"]
        try:
            attrs["form_data"] = validate_form_data(stage.pipeline, data)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"form_data": exc.message_dict})
        return attrs


class MoveDealSerializer(serializers.Serializer):
    stage = serializers.PrimaryKeyRelatedField(queryset=Stage.objects.all())


class LoseDealSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=255, help_text="Motivo da perda (obrigatório)")


class ActivitySerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = Activity
        fields = [
            "id", "contact", "deal", "kind", "text", "payload", "channel", "external_id", "author", "author_name",
            "created_at",
        ]
        read_only_fields = ["author", "created_at"]

    def get_author_name(self, activity) -> str | None:
        user = activity.author
        return (user.get_full_name() or user.get_username()) if user else None

    def validate_kind(self, value):
        if value == Activity.Kind.STAGE_CHANGE:
            raise serializers.ValidationError(_("Mudança de etapa é registrada automaticamente; use /deals/{id}/move/."))
        return value

    def validate(self, attrs):
        deal = attrs.get("deal")
        if not attrs.get("contact") and not deal:
            raise serializers.ValidationError(_("Informe contact ou deal."))
        if deal and not attrs.get("contact"):
            attrs["contact"] = deal.contact
        return attrs


class NoteSerializer(serializers.ModelSerializer):
    """Anotação do negócio = Activity do tipo "note" (a mesma linha do tempo de /activities/)."""

    text = serializers.CharField(max_length=5000, trim_whitespace=True)
    author = serializers.SerializerMethodField()

    class Meta:
        model = Activity
        fields = ["id", "text", "author", "created_at"]
        read_only_fields = ["created_at"]

    def get_author(self, note) -> dict | None:
        ref = user_ref(note.author)
        return {**ref, "avatar": avatar_url(note.author)} if ref else None


class InboundMessageSerializer(serializers.Serializer):
    channel = serializers.CharField(max_length=30, required=False, default="whatsapp")
    name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    text = serializers.CharField(required=False, allow_blank=True, default="")
    external_id = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    timestamp = serializers.DateTimeField(required=False)

    def get_fields(self):
        fields = super().get_fields()
        # "from" é palavra reservada em Python, então o campo é declarado aqui.
        fields["from"] = serializers.CharField(max_length=30, help_text="Telefone em E.164, ex.: +5511999990000")
        return fields

    def validate(self, attrs):
        phone = normalize_phone(attrs["from"])
        if not is_e164(phone):
            raise serializers.ValidationError({"from": _("Use o formato E.164, ex.: +5511999990000.")})
        attrs["from"] = phone
        return attrs


class InboundResultSerializer(serializers.Serializer):
    activity_id = serializers.IntegerField()
    contact_id = serializers.IntegerField()
    created = serializers.BooleanField()
    contact_created = serializers.BooleanField()


class WebhookEndpointSerializer(serializers.ModelSerializer):
    class Meta:
        model = WebhookEndpoint
        fields = ["id", "url", "events", "secret", "active", "description", "created_at"]
        read_only_fields = ["secret", "created_at"]

    def validate_events(self, value):
        from .webhooks import EVENTS

        if not isinstance(value, list) or not value:
            raise serializers.ValidationError(_("Informe uma lista de eventos: %(events)s.") % {"events": ", ".join(EVENTS)})
        unknown = sorted(set(value) - set(EVENTS))
        if unknown:
            raise serializers.ValidationError(_("Eventos desconhecidos: %(events)s.") % {"events": ", ".join(unknown)})
        return value


class WebhookDeliverySerializer(serializers.ModelSerializer):
    state = serializers.CharField(read_only=True, help_text="entregue | pendente | falhou")

    class Meta:
        model = WebhookDelivery
        fields = [
            "id", "endpoint", "event", "payload", "status_code", "response", "success", "state",
            "attempts", "next_attempt_at", "last_attempt_at", "created_at",
        ]
        read_only_fields = fields
