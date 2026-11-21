from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.translation import gettext as _
from rest_framework import serializers

from .models import Activity, Contact, Deal, FormField, Pipeline, Source, Stage, Tag, WebhookDelivery, WebhookEndpoint
from .phone import is_e164, normalize_phone
from .pipeline_form import validate_form_data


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


class DealSerializer(serializers.ModelSerializer):
    tags = TagNamesField(many=True, required=False)
    source = SourceNameField(required=False, allow_null=True, help_text="Nome da origem; criada se não existir")
    contact_name = serializers.CharField(source="contact.name", read_only=True, default=None)
    owner_name = serializers.SerializerMethodField()
    owner_avatar = serializers.SerializerMethodField()

    class Meta:
        model = Deal
        fields = [
            "id", "title", "contact", "contact_name", "pipeline", "stage", "status", "closed_at", "lost_reason",
            "source", "phone", "email", "value", "recurring_value", "owner", "owner_name", "owner_avatar",
            "tags", "form_data", "created_at", "updated_at",
        ]
        read_only_fields = ["pipeline", "status", "closed_at", "lost_reason", "created_at", "updated_at"]

    def get_owner_name(self, deal) -> str | None:
        return (deal.owner.get_full_name() or deal.owner.get_username()) if deal.owner else None

    def get_owner_avatar(self, deal) -> str | None:
        return avatar_url(deal.owner)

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
