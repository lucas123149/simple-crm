"""Configuração de e-mail pela API (papel Configurador). A senha é só de escrita."""

from django.utils.translation import gettext as _
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .mailer import active_config, describe_error, send_test
from .models import EmailSettings
from .permissions import BASE, IsConfigurator


class EmailSettingsSerializer(serializers.ModelSerializer):
    password = serializers.CharField(
        write_only=True, required=False, allow_null=True, allow_blank=True, trim_whitespace=False,
        help_text="Só escrita. Omita (ou null) para manter a atual; \"\" apaga.",
    )
    has_password = serializers.BooleanField(read_only=True)
    active_source = serializers.SerializerMethodField(help_text="De onde vem a configuração usada agora")

    class Meta:
        model = EmailSettings
        fields = [
            "enabled", "backend", "host", "port", "username", "password", "has_password", "security",
            "from_email", "from_name", "active_source", "updated_at",
        ]
        read_only_fields = ["updated_at"]

    def get_active_source(self, obj) -> str:
        return active_config().source

    def validate_port(self, value):
        if not 1 <= value <= 65535:
            raise serializers.ValidationError(_("Informe uma porta entre 1 e 65535."))
        return value

    def validate(self, attrs):
        data = {f: attrs.get(f, getattr(self.instance, f)) for f in ("enabled", "backend", "host", "from_email")}
        if errors := EmailSettings.required_errors(**data):
            raise serializers.ValidationError(errors)
        return attrs

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        if password is not None:
            instance.set_password(password)
        return super().update(instance, validated_data)


class TestEmailSerializer(serializers.Serializer):
    to = serializers.EmailField(help_text="Endereço que vai receber o e-mail de teste")


TEST_RESULT = inline_serializer(
    "EmailTestResult",
    {
        "ok": serializers.BooleanField(),
        "source": serializers.CharField(help_text="database | env | console"),
        "to": serializers.EmailField(required=False),
        "code": serializers.CharField(required=False, help_text="smtp_auth, smtp_connect, smtp_tls..."),
        "detail": serializers.CharField(required=False),
    },
)


class EmailSettingsView(APIView):
    permission_classes = [*BASE, IsConfigurator]

    @extend_schema(responses=EmailSettingsSerializer)
    def get(self, request):
        return Response(EmailSettingsSerializer(EmailSettings.load()).data)

    @extend_schema(request=EmailSettingsSerializer, responses=EmailSettingsSerializer)
    def put(self, request):
        return self._save(request, partial=False)

    @extend_schema(request=EmailSettingsSerializer, responses=EmailSettingsSerializer)
    def patch(self, request):
        return self._save(request, partial=True)

    def _save(self, request, partial):
        serializer = EmailSettingsSerializer(EmailSettings.load(), data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(EmailSettingsSerializer(serializer.instance).data)


class EmailTestView(APIView):
    """Envia um e-mail de teste com a configuração ativa e devolve o resultado."""

    permission_classes = [*BASE, IsConfigurator]

    @extend_schema(request=TestEmailSerializer, responses={200: TEST_RESULT, 400: TEST_RESULT})
    def post(self, request):
        serializer = TestEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        to = serializer.validated_data["to"]
        config = active_config()
        try:
            send_test(to)
        except Exception as exc:  # erro do backend/SMTP vira mensagem traduzida, sem a senha
            code, detail = describe_error(exc, config)
            return Response(
                {"ok": False, "source": config.source, "code": code, "detail": detail},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"ok": True, "source": config.source, "to": to})
