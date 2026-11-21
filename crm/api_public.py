"""Endpoints públicos (sem login) para landing pages: visita de campanha e captura de lead.

Protegidos por PUBLIC_LEADS_ENABLED (desligado por padrão), AnonRateThrottle e, no lead,
um campo honeypot (`website`). O IP nunca é salvo: a visita guarda só um hash SHA-256 com salt.
"""

import hashlib

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import permissions, serializers, status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from .models import PUBLIC_LEAD_CHANNEL, Activity, Campaign, Contact, Deal, Pipeline
from .phone import is_e164, normalize_phone

HONEYPOT = "website"
OK = inline_serializer("PublicOk", {"ok": serializers.BooleanField()})


class PublicView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AnonRateThrottle]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not settings.PUBLIC_LEADS_ENABLED:
            raise PermissionDenied(_("A captura pública de leads está desativada."))


def campaign_problem(campaign, today=None):
    """Motivo (traduzido) para a campanha não aceitar lead agora, ou None. Não olha max_uses."""
    today = today or timezone.localdate()
    if not campaign.active:
        return _("Esta campanha não está ativa.")
    if campaign.valid_from and today < campaign.valid_from:
        return _("Esta campanha ainda não começou.")
    if campaign.valid_until and today > campaign.valid_until:
        return _("Esta campanha expirou.")
    return None


def visitor_hash(campaign, day, ip):
    salt = settings.CAMPAIGN_VISIT_SALT or f"campaign-visit:{settings.SECRET_KEY}"
    return hashlib.sha256(f"{salt}:{campaign.pk}:{day.isoformat()}:{ip}".encode()).hexdigest()


class CampaignVisitView(PublicView):
    """Conta uma visita (única por IP e dia) numa campanha ativa e dentro do período."""

    @extend_schema(request=None, responses=inline_serializer("CampaignVisit", {"counted": serializers.BooleanField()}))
    def post(self, request, code):
        campaign = Campaign.objects.filter(code=code.lower()).first()
        if campaign is None or campaign_problem(campaign):
            raise NotFound(_("Campanha não encontrada ou fora do período."))
        day = timezone.localdate()
        ip = AnonRateThrottle().get_ident(request)
        _visit, created = campaign.page_visits.get_or_create(day=day, visitor_hash=visitor_hash(campaign, day, ip))
        return Response({"counted": created})


class PublicLeadSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    message = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")
    campaign = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    website = serializers.CharField(required=False, allow_blank=True, help_text="Honeypot: deixe vazio e escondido")

    def validate_phone(self, value):
        phone = normalize_phone(value)
        if phone and not is_e164(phone):
            raise serializers.ValidationError(_("Use o formato E.164, ex.: +5511999990000."))
        return phone

    def validate_campaign(self, value):
        if not value:
            return None
        campaign = Campaign.objects.filter(code=value.strip().lower()).first()
        if campaign is None:
            raise serializers.ValidationError(_("Código de campanha inválido."))
        if problem := campaign_problem(campaign):
            raise serializers.ValidationError(problem)
        return campaign

    def validate(self, attrs):
        if not attrs["phone"] and not attrs["email"]:
            raise serializers.ValidationError({"phone": [_("Informe um telefone ou um e-mail.")]})
        return attrs


class PublicLeadView(PublicView):
    """Cria contato + negócio na primeira etapa do primeiro funil, atribuído à campanha."""

    @extend_schema(request=PublicLeadSerializer, responses={201: OK})
    def post(self, request):
        if str(request.data.get(HONEYPOT, "")).strip():
            return Response({"ok": True}, status=status.HTTP_201_CREATED)  # bot: finge sucesso, não grava
        serializer = PublicLeadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        pipeline = Pipeline.objects.order_by("id").first()
        stage = pipeline.stages.order_by("order", "id").first() if pipeline else None
        if stage is None:
            return Response(
                {"detail": _("Nenhum funil configurado para receber leads.")},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        with transaction.atomic():
            campaign = data["campaign"]
            if campaign is not None:
                # Trava a campanha: dois leads simultâneos não passam do max_uses.
                campaign = Campaign.objects.select_for_update().get(pk=campaign.pk)
                if campaign.max_uses is not None and campaign.public_leads().count() >= campaign.max_uses:
                    raise serializers.ValidationError({"campaign": [_("Esta campanha atingiu o limite de leads.")]})
            contact = Contact.objects.filter(phone=data["phone"]).first() if data["phone"] else None
            if contact is None:
                contact = Contact.objects.create(name=data["name"], phone=data["phone"], email=data["email"])
            deal = Deal.objects.create(
                title=data["name"], contact=contact, stage=stage, phone=data["phone"], email=data["email"],
                owner=campaign.owner if campaign else None, source=campaign.source if campaign else None,
                campaign=campaign,
            )
            Activity.objects.create(
                deal=deal, contact=contact, kind=Activity.Kind.MESSAGE_IN, channel=PUBLIC_LEAD_CHANNEL,
                text=data["message"], payload={"campaign": campaign.code if campaign else None},
            )
        return Response({"ok": True}, status=status.HTTP_201_CREATED)
