"""API da conta do usuário logado: login por sessão (frontend), /me, perfil, avatar, senha e token.

O frontend usa sessão + CSRF (cookies `sessionid` e `csrftoken`, header `X-CSRFToken`).
Tokens ficam para integrações e exigem o papel Desenvolvedor (crm/permissions.py).
"""

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout, password_validation, update_session_auth_hash
from django.core.exceptions import ValidationError as DjangoValidationError
from django.middleware.csrf import get_token
from django.urls import reverse
from django.utils.decorators import method_decorator
from django.utils.translation import gettext as _
from django.views.decorators.csrf import ensure_csrf_cookie
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import mixins, permissions, serializers, status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .authentication import SessionAuthentication
from .branding import get_brand
from .models import Profile, SavedView
from .permissions import BASE, IsConfigurator, IsDeveloper
from .roles import CONFIGURATOR, DEVELOPER, SELLER, SUPERVISOR
from .serializers import avatar_url, user_ref

User = get_user_model()
ROLES = {"seller": SELLER, "supervisor": SUPERVISOR, "configurator": CONFIGURATOR, "developer": DEVELOPER}


class SupervisorRefMixin(serializers.Serializer):
    supervisor = serializers.SerializerMethodField(help_text="{id, name} do supervisor direto ou null")

    def get_supervisor(self, user) -> dict | None:
        profile = getattr(user, "profile", None)
        return user_ref(profile.supervisor) if profile and profile.supervisor_id else None


class MeSerializer(SupervisorRefMixin, serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    avatar = serializers.SerializerMethodField()
    roles = serializers.SerializerMethodField()
    tour_seen = serializers.BooleanField(required=False, help_text="Já viu o tour do front (fica no perfil)")

    class Meta:
        model = User
        fields = [
            "id", "username", "first_name", "last_name", "name", "email", "avatar", "is_superuser", "roles",
            "tour_seen", "supervisor",
        ]
        read_only_fields = ["id", "username", "email", "is_superuser"]

    def to_representation(self, user):
        profile = Profile.objects.filter(user=user).first()
        user.tour_seen = bool(profile and profile.tour_seen)
        return super().to_representation(user)

    def update(self, user, validated_data):
        if "tour_seen" in validated_data:
            Profile.objects.update_or_create(user=user, defaults={"tour_seen": validated_data.pop("tour_seen")})
        return super().update(user, validated_data)

    def get_name(self, user) -> str:
        return user.get_full_name() or user.get_username()

    def get_avatar(self, user) -> str | None:
        return avatar_url(user)

    def get_roles(self, user) -> dict[str, bool]:
        return {name: user.has_perm(perm) for name, perm in ROLES.items()}


class UserSerializer(SupervisorRefMixin, serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    avatar = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "name", "avatar", "supervisor"]

    def get_name(self, user) -> str:
        return user.get_full_name() or user.get_username()

    def get_avatar(self, user) -> str | None:
        return avatar_url(user)


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(style={"input_type": "password"})


class CurrentPasswordField(serializers.CharField):
    def __init__(self, **kwargs):
        super().__init__(style={"input_type": "password"}, write_only=True, **kwargs)


class CurrentPasswordSerializer(serializers.Serializer):
    """Alterações críticas pedem a senha atual (conferida com check_password)."""

    current_password = CurrentPasswordField()

    def validate_current_password(self, value):
        if not self.context["user"].check_password(value):
            raise serializers.ValidationError(_("Senha atual incorreta."))
        return value


class EmailChangeSerializer(CurrentPasswordSerializer):
    email = serializers.EmailField()


class PasswordChangeSerializer(CurrentPasswordSerializer):
    new_password = CurrentPasswordField()

    def validate_new_password(self, value):
        try:
            password_validation.validate_password(value, self.context["user"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        return value


class AvatarSerializer(serializers.Serializer):
    avatar = serializers.ImageField(help_text="JPEG, PNG ou WebP (multipart/form-data)")

    def validate_avatar(self, value):
        for validator in Profile._meta.get_field("avatar").validators:
            try:
                validator(value)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(exc.messages)
        return value


def _me(request):
    return Response(MeSerializer(request.user).data)


class ConfigView(APIView):
    """Marca e preferências públicas do app (sem login), para a tela de login e o tema."""

    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    @extend_schema(
        responses=inline_serializer(
            "AppConfig",
            {
                "app_name": serializers.CharField(),
                "logo_url": serializers.CharField(allow_null=True),
                "brand_color": serializers.CharField(help_text="#rrggbb"),
                "currency": serializers.CharField(help_text="ISO 4217"),
                "default_locale": serializers.CharField(help_text="ex.: pt-BR"),
                "login_footer": serializers.CharField(),
                "public_leads_enabled": serializers.BooleanField(help_text="POST /public/leads/ e visitas ligados"),
                "stale_days": serializers.IntegerField(help_text="Dias sem atualização para marcar negócio parado"),
                "api_docs_url": serializers.CharField(help_text="Swagger UI da API, caminho na mesma origem (ex.: /api/docs/)"),
            },
        )
    )
    def get(self, request):
        return Response(
            {
                **get_brand(request),
                "public_leads_enabled": settings.PUBLIC_LEADS_ENABLED,
                "stale_days": settings.CRM_STALE_DAYS,
                "api_docs_url": reverse("api-docs"),
            }
        )


@method_decorator(ensure_csrf_cookie, name="get")
class CsrfView(APIView):
    """Garante o cookie `csrftoken` (chame antes do login). Também devolve o valor no corpo."""

    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    @extend_schema(responses=inline_serializer("Csrf", {"csrfToken": serializers.CharField()}))
    def get(self, request):
        return Response({"csrfToken": get_token(request)})


class LoginView(APIView):
    """Login por sessão (frontend). Exige o header X-CSRFToken. Responde como GET /me/."""

    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    @extend_schema(request=LoginSerializer, responses=MeSerializer)
    def post(self, request):
        SessionAuthentication().enforce_csrf(request)  # 403 em JSON, traduzido
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(request, **serializer.validated_data)
        if user is None:
            return Response({"detail": _("Usuário ou senha inválidos.")}, status=status.HTTP_400_BAD_REQUEST)
        login(request, user)
        return _me(request)


class LogoutView(APIView):
    permission_classes = [permissions.AllowAny]

    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    """Usuário logado, papéis e perfil (nome). E-mail, senha e foto têm rotas próprias."""

    permission_classes = BASE

    @extend_schema(responses=MeSerializer)
    def get(self, request):
        return _me(request)

    @extend_schema(request=MeSerializer, responses=MeSerializer)
    def patch(self, request):
        serializer = MeSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return _me(request)


class AvatarView(APIView):
    permission_classes = BASE
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(request={"multipart/form-data": AvatarSerializer}, responses=MeSerializer)
    def post(self, request):
        serializer = AvatarSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile, _ = Profile.objects.get_or_create(user=request.user)
        if profile.avatar:
            profile.avatar.delete(save=False)
        profile.avatar = serializer.validated_data["avatar"]
        profile.save()
        return _me(request)

    @extend_schema(request=None, responses=MeSerializer)
    def delete(self, request):
        profile, _ = Profile.objects.get_or_create(user=request.user)
        if profile.avatar:
            profile.avatar.delete(save=False)
            profile.save()
        return _me(request)


class EmailView(APIView):
    permission_classes = BASE

    @extend_schema(request=EmailChangeSerializer, responses=MeSerializer)
    def post(self, request):
        serializer = EmailChangeSerializer(data=request.data, context={"user": request.user})
        serializer.is_valid(raise_exception=True)
        request.user.email = serializer.validated_data["email"]
        request.user.save(update_fields=["email"])
        return _me(request)


class PasswordView(APIView):
    permission_classes = BASE

    @extend_schema(request=PasswordChangeSerializer, responses={204: None})
    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={"user": request.user})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save()
        update_session_auth_hash(request, request.user)  # a sessão continua válida
        return Response(status=status.HTTP_204_NO_CONTENT)


class TokenView(APIView):
    """Token de API do próprio usuário (papel Desenvolvedor).

    GET só diz se existe (últimos 4 caracteres e data); a chave inteira aparece apenas
    na resposta do POST, que gera um novo e invalida o anterior. DELETE revoga.
    """

    permission_classes = [*BASE, IsDeveloper]
    status_schema = inline_serializer(
        "ApiTokenStatus",
        {
            "exists": serializers.BooleanField(),
            "last4": serializers.CharField(allow_null=True),
            "created": serializers.DateTimeField(allow_null=True),
        },
    )
    created_schema = inline_serializer(
        "ApiTokenCreated",
        {
            "key": serializers.CharField(help_text="Chave completa; só aparece aqui"),
            "last4": serializers.CharField(),
            "created": serializers.DateTimeField(),
        },
    )

    @staticmethod
    def describe(token):
        if not token:
            return {"exists": False, "last4": None, "created": None}
        return {"exists": True, "last4": token.key[-4:], "created": serializers.DateTimeField().to_representation(token.created)}

    @extend_schema(responses=status_schema)
    def get(self, request):
        return Response(self.describe(Token.objects.filter(user=request.user).first()))

    @extend_schema(request=None, responses={201: created_schema})
    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        token = Token.objects.create(user=request.user)
        body = self.describe(token)
        del body["exists"]
        return Response({"key": token.key, **body}, status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses={204: None})
    def delete(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class UserSupervisorSerializer(serializers.Serializer):
    supervisor = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(is_active=True), allow_null=True, help_text="ID do supervisor ou null"
    )

    def validate_supervisor(self, value):
        profile = Profile.objects.filter(user=self.context["user"]).first() or Profile(user=self.context["user"])
        if problem := profile.supervisor_error(value.pk if value else None):
            raise serializers.ValidationError(problem)
        return value


class UserViewSet(viewsets.ReadOnlyModelViewSet):
    """Usuários ativos (para escolher o responsável de um negócio). PATCH só troca o supervisor."""

    permission_classes = BASE
    serializer_class = UserSerializer
    queryset = (
        User.objects.filter(is_active=True)
        .select_related("profile__supervisor__profile")
        .order_by("first_name", "username")
    )

    @extend_schema(request=UserSupervisorSerializer, responses=UserSerializer)
    def partial_update(self, request, pk=None):
        """Define o supervisor direto (papel Configurador). Não altera papéis nem permissões."""
        if not IsConfigurator().has_permission(request, self):
            self.permission_denied(request, message=IsConfigurator.message)
        user = self.get_object()
        serializer = UserSupervisorSerializer(data=request.data, context={"user": user})
        serializer.is_valid(raise_exception=True)
        Profile.objects.update_or_create(user=user, defaults={"supervisor": serializer.validated_data["supervisor"]})
        return Response(UserSerializer(self.get_queryset().get(pk=user.pk)).data)


class SavedViewSerializer(serializers.ModelSerializer):
    class Meta:
        model = SavedView
        fields = ["id", "name", "scope", "query", "position"]

    def validate_query(self, value):
        return value.strip().lstrip("?")


class SavedViewViewSet(
    mixins.ListModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """Filtros salvos do próprio usuário (nunca enxerga os de outra pessoa). ?scope=board|report."""

    permission_classes = BASE
    serializer_class = SavedViewSerializer
    queryset = SavedView.objects.none()  # só para o schema; o real vem de get_queryset
    pagination_class = None
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        qs = SavedView.objects.filter(user=self.request.user)
        if scope := self.request.query_params.get("scope"):
            qs = qs.filter(scope=scope)
        return qs

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

