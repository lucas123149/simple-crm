from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count, OuterRef, Q, Subquery, Sum
from django.db.models.functions import Coalesce
from django.utils.translation import gettext as _
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, permissions, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from . import dashboard
from .inbound import ingest_message
from .models import (
    PUBLIC_LEAD_CHANNEL,
    Activity,
    Campaign,
    CampaignVisit,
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
from .phone import normalize_phone
from .permissions import BASE, ConfiguratorWrites, IsConfigurator, IsDeveloper, IsSupervisor, SellerWrites
from .pipeline_form import error_message
from .roles import sees_all_deals, visible_deals
from .reports import (
    DEFAULT_ORDERING,
    FILTER_PARAMS,
    ORDERING_FIELDS,
    InvalidOrdering,
    csv_response,
    filter_deals,
    order_deals,
)
from .webhooks import schedule_resend
from .serializers import (
    ActivitySerializer,
    CampaignSerializer,
    ContactSerializer,
    DealSerializer,
    FormFieldSerializer,
    InboundMessageSerializer,
    InboundResultSerializer,
    LoseDealSerializer,
    MoveDealSerializer,
    NoteSerializer,
    PipelineSerializer,
    SourceSerializer,
    StageSerializer,
    TagSerializer,
    WebhookDeliverySerializer,
    WebhookEndpointSerializer,
    with_duplicate_flag,
)

TAG_PARAM = OpenApiParameter("tag", str, description="Filtra pelo nome da tag")
SEARCH_PARAM = OpenApiParameter("search", str, description="Busca por texto")


# BASE: autenticado; se for por token, precisa do papel Desenvolvedor (crm/permissions.py).
# Ler cadastros é livre para quem está logado; escrever em configurações exige Configurador
# e em negócios/contatos/atividades, Vendedor.
CONFIG_PERMISSIONS = [*BASE, ConfiguratorWrites]
SELLER_PERMISSIONS = [*BASE, SellerWrites]

FILTER_PARAMETERS = [
    OpenApiParameter("status", str, enum=["open", "won", "lost"]),
    OpenApiParameter("pipeline", int),
    OpenApiParameter("stage", int),
    OpenApiParameter("tag", str, description="Nome da tag"),
    OpenApiParameter("source", str, description="ID ou nome da origem"),
    OpenApiParameter("date_field", str, enum=["created", "closed"], description="Campo do período (padrão: created)"),
    OpenApiParameter("date_from", str, description="AAAA-MM-DD"),
    OpenApiParameter("date_to", str, description="AAAA-MM-DD"),
    OpenApiParameter("team", int, description="ID do supervisor: negócios dele e da equipe direta"),
    OpenApiParameter("campaign", str, description="Código da campanha"),
]
ORDERING_PARAMETER = OpenApiParameter(
    "ordering", str, enum=[*ORDERING_FIELDS, *(f"-{f}" for f in ORDERING_FIELDS)],
    description=f"Um campo; \"-\" na frente = decrescente. Padrão: {DEFAULT_ORDERING}",
)


def report_queryset(request):
    """Filtros + `ordering` do relatório e do CSV; ordering inválido vira 400 traduzido."""
    try:
        return order_deals(filter_deals(request.query_params), request.query_params.get("ordering"))
    except InvalidOrdering as exc:
        raise serializers.ValidationError({"ordering": [str(exc)]}) from exc


class Pagination(PageNumberPagination):
    """50 por página; o front pode pedir até 500 com ?page_size= (ex.: kanban)."""

    page_size_query_param = "page_size"
    max_page_size = 500


def _conflict(message):
    return Response({"detail": message}, status=status.HTTP_409_CONFLICT)


class TagViewSet(viewsets.ModelViewSet):
    permission_classes = CONFIG_PERMISSIONS
    queryset = Tag.objects.all()
    serializer_class = TagSerializer


class SourceViewSet(viewsets.ModelViewSet):
    permission_classes = CONFIG_PERMISSIONS
    queryset = Source.objects.all()
    serializer_class = SourceSerializer


def _count(qs):
    return Coalesce(Subquery(qs.order_by().values("campaign").annotate(n=Count("pk", distinct=True)).values("n")), 0)


class CampaignViewSet(viewsets.ModelViewSet):
    """Campanhas: leitura para qualquer usuário logado (modal do negócio); escrita, Configurador."""

    permission_classes = CONFIG_PERMISSIONS
    serializer_class = CampaignSerializer

    def get_queryset(self):
        campaign = OuterRef("pk")
        return Campaign.objects.annotate(
            visits=_count(CampaignVisit.objects.filter(campaign=campaign)),
            leads=_count(Deal.objects.filter(campaign=campaign, activities__channel=PUBLIC_LEAD_CHANNEL)),
            won=_count(Deal.objects.filter(campaign=campaign, status=Deal.Status.WON)),
        )


class PipelineViewSet(viewsets.ModelViewSet):
    permission_classes = CONFIG_PERMISSIONS
    queryset = Pipeline.objects.prefetch_related("stages", "form_fields")
    serializer_class = PipelineSerializer

    def destroy(self, request, *args, **kwargs):
        pipeline = self.get_object()
        if pipeline.deals.exists():
            return _conflict(_("O funil tem negócios; mova ou exclua os negócios antes."))
        return super().destroy(request, *args, **kwargs)


class StageViewSet(viewsets.ModelViewSet):
    permission_classes = CONFIG_PERMISSIONS
    queryset = Stage.objects.all()
    serializer_class = StageSerializer

    @extend_schema(parameters=[OpenApiParameter("pipeline", int)])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = Stage.objects.all()
        if pipeline := self.request.query_params.get("pipeline"):
            qs = qs.filter(pipeline_id=pipeline)
        return qs

    def destroy(self, request, *args, **kwargs):
        stage = self.get_object()
        if n := stage.deals.count():
            return _conflict(
                _("A etapa \"%(stage)s\" tem %(count)s negócio(s); mova-os antes de excluir.") % {"stage": stage.name, "count": n}
            )
        return super().destroy(request, *args, **kwargs)


class FormFieldViewSet(viewsets.ModelViewSet):
    """Campos do formulário padrão de cada funil (respostas ficam em Deal.form_data[key])."""

    permission_classes = CONFIG_PERMISSIONS
    serializer_class = FormFieldSerializer

    @extend_schema(parameters=[OpenApiParameter("pipeline", int)])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = FormField.objects.all()
        if pipeline := self.request.query_params.get("pipeline"):
            qs = qs.filter(pipeline_id=pipeline)
        return qs


class ContactViewSet(viewsets.ModelViewSet):
    permission_classes = SELLER_PERMISSIONS
    serializer_class = ContactSerializer

    @extend_schema(parameters=[TAG_PARAM, SEARCH_PARAM, OpenApiParameter("phone", str, description="E.164")])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = Contact.objects.prefetch_related("tags")
        params = self.request.query_params
        if tag := params.get("tag"):
            qs = qs.filter(tags__name=tag)
        if phone := params.get("phone"):
            qs = qs.filter(phone=normalize_phone(phone))
        if search := params.get("search"):
            qs = qs.filter(
                Q(name__icontains=search) | Q(email__icontains=search) | Q(phone__icontains=search)
                | Q(company__icontains=search)
            )
        return qs.distinct()


class DealViewSet(viewsets.ModelViewSet):
    permission_classes = SELLER_PERMISSIONS
    serializer_class = DealSerializer
    pagination_class = Pagination

    @extend_schema(
        parameters=[
            TAG_PARAM,
            SEARCH_PARAM,
            OpenApiParameter("pipeline", int),
            OpenApiParameter("stage", int),
            OpenApiParameter("contact", int),
            OpenApiParameter("status", str, enum=["open", "won", "lost"]),
            OpenApiParameter("source", str, description="Nome da origem"),
            OpenApiParameter("campaign", str, description="Código da campanha"),
        ]
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = Deal.objects.select_related("stage", "contact", "source", "owner__profile", "campaign").prefetch_related(
            "tags"
        )
        qs = visible_deals(qs, self.request.user)  # vendedor sem Supervisor: só os dele (outro id = 404)
        params = self.request.query_params
        for field in ("pipeline", "stage", "contact"):
            if value := params.get(field):
                qs = qs.filter(**{f"{field}_id": value})
        if tag := params.get("tag"):
            qs = qs.filter(tags__name=tag)
        if source := params.get("source"):
            qs = qs.filter(source__name=source)
        if campaign := params.get("campaign"):
            qs = qs.filter(campaign__code=campaign.strip().lower())
        if deal_status := params.get("status"):
            qs = qs.filter(status=deal_status)
        if search := params.get("search"):
            qs = qs.filter(Q(title__icontains=search) | Q(contact__name__icontains=search))
        return with_duplicate_flag(qs.distinct())

    def perform_create(self, serializer):
        serializer.save(owner=serializer.validated_data.get("owner") or self.request.user)

    def perform_update(self, serializer):
        serializer.instance._actor = self.request.user
        serializer.save()

    @extend_schema(request=MoveDealSerializer, responses=DealSerializer)
    @action(detail=True, methods=["post"])
    def move(self, request, pk=None):
        """Move o negócio para outra etapa (gera atividade e webhook deal.stage_changed)."""
        deal = self.get_object()
        serializer = MoveDealSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        stage = serializer.validated_data["stage"]
        if problem := error_message(stage.pipeline, deal.form_data):
            return Response({"detail": problem}, status=status.HTTP_400_BAD_REQUEST)
        deal._actor = request.user
        deal.stage = stage
        deal.save()
        return Response(DealSerializer(deal, context=self.get_serializer_context()).data)

    @extend_schema(
        parameters=[
            *FILTER_PARAMETERS,
            ORDERING_PARAMETER,
            OpenApiParameter("ids", str, description="Só estes negócios (ex.: 1,2,3), somados aos filtros"),
        ],
        responses={(200, "text/csv"): str},
    )
    @action(detail=False, methods=["get"], permission_classes=[*BASE, IsSupervisor])
    def export(self, request):
        """Exporta os negócios filtrados em CSV (mesmo formato do relatório da tela)."""
        qs = report_queryset(request)
        if (raw := request.query_params.get("ids", "").strip()) != "":
            parts = [p.strip() for p in raw.split(",")]
            if not all(p.isdigit() for p in parts):
                raise serializers.ValidationError(
                    {"ids": [_("Use IDs numéricos separados por vírgula, ex.: 1,2,3.")]}
                )
            qs = qs.filter(pk__in=[int(p) for p in parts])
        return csv_response(qs, "negocios.csv")

    @extend_schema(methods=["GET"], responses=NoteSerializer(many=True))
    @extend_schema(methods=["POST"], request=NoteSerializer, responses={201: NoteSerializer})
    @action(detail=True, methods=["get", "post"])
    def notes(self, request, pk=None):
        """Anotações do negócio (mais novas primeiro). Ler: logado; criar: Vendedor."""
        deal = self.get_object()
        if request.method == "GET":
            notes = deal.activities.filter(kind=Activity.Kind.NOTE).select_related("author__profile")
            return Response(NoteSerializer(notes, many=True).data)
        serializer = NoteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        note = serializer.save(deal=deal, contact=deal.contact, kind=Activity.Kind.NOTE, author=request.user)
        return Response(NoteSerializer(note).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses={204: None})
    @action(detail=True, methods=["delete"], url_path=r"notes/(?P<note_id>\d+)", permission_classes=BASE)
    def delete_note(self, request, pk=None, note_id=None):
        """Apaga uma anotação: só o autor ou quem tem o papel Supervisor."""
        deal = self.get_object()
        note = deal.activities.filter(kind=Activity.Kind.NOTE, pk=note_id).first()
        if note is None:
            raise NotFound()
        if note.author_id != request.user.id and not IsSupervisor().has_permission(request, self):
            raise PermissionDenied(_("Só o autor ou um supervisor pode apagar esta anotação."))
        note.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    def _change_status(self, request, method, *args):
        deal = self.get_object()
        try:
            getattr(deal, method)(*args, actor=request.user)
        except DjangoValidationError as exc:
            return Response({"detail": " ".join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(DealSerializer(deal, context=self.get_serializer_context()).data)

    @extend_schema(request=None, responses=DealSerializer)
    @action(detail=True, methods=["post"])
    def win(self, request, pk=None):
        """Marca como ganho (a etapa atual precisa permitir ganho). Gera o webhook deal.won."""
        return self._change_status(request, "mark_won")

    @extend_schema(request=LoseDealSerializer, responses=DealSerializer)
    @action(detail=True, methods=["post"])
    def lose(self, request, pk=None):
        """Marca como perdido com motivo (a etapa atual precisa permitir perda). Gera o webhook deal.lost."""
        serializer = LoseDealSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return self._change_status(request, "mark_lost", serializer.validated_data["reason"])

    @extend_schema(request=None, responses=DealSerializer)
    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        """Volta um negócio ganho/perdido para em andamento."""
        return self._change_status(request, "reopen")


class ActivityViewSet(
    mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    permission_classes = SELLER_PERMISSIONS
    serializer_class = ActivitySerializer

    @extend_schema(parameters=[OpenApiParameter("contact", int), OpenApiParameter("deal", int)])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = Activity.objects.all()
        if not sees_all_deals(self.request.user):
            qs = qs.filter(Q(deal__isnull=True) | Q(deal__in=visible_deals(Deal.objects.all(), self.request.user)))
        for field in ("contact", "deal"):
            if value := self.request.query_params.get(field):
                qs = qs.filter(**{f"{field}_id": value})
        return qs

    def get_serializer(self, *args, **kwargs):
        serializer = super().get_serializer(*args, **kwargs)
        if "deal" in getattr(serializer, "fields", {}):  # negócio de outro: "objeto não existe" (400)
            serializer.fields["deal"].queryset = visible_deals(Deal.objects.all(), self.request.user)
        return serializer

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


REPORT_PARAMETERS = [
    *FILTER_PARAMETERS,
    ORDERING_PARAMETER,
    OpenApiParameter("page", int),
    OpenApiParameter("page_size", int, description="até 500"),
]


class ReportView(APIView):
    """Relatório de negócios (mesmos filtros da tela /relatorios/), paginado e com totais."""

    permission_classes = [*BASE, IsSupervisor]

    @extend_schema(parameters=REPORT_PARAMETERS, responses=DealSerializer(many=True))
    def get(self, request):
        qs = report_queryset(request)
        totals = Deal.objects.filter(pk__in=qs.values("pk")).aggregate(
            value=Sum("value"), recurring_value=Sum("recurring_value")
        )
        paginator = Pagination()
        page = paginator.paginate_queryset(with_duplicate_flag(qs.select_related("owner__profile")), request, view=self)
        response = paginator.get_paginated_response(DealSerializer(page, many=True).data)
        response.data["totals"] = {k: f"{v or 0:.2f}" for k, v in totals.items()}
        response.data["filters"] = {k: request.query_params.get(k, "") for k in FILTER_PARAMS}
        return response


class DashboardView(APIView):
    """Painel: KPIs, série e quebras por responsável, origem e campanha (papel Supervisor)."""

    permission_classes = [*BASE, IsSupervisor]

    @extend_schema(
        parameters=[
            OpenApiParameter("from", str, description="AAAA-MM-DD (padrão: 29 dias antes de to)"),
            OpenApiParameter("to", str, description="AAAA-MM-DD (padrão: hoje)"),
            OpenApiParameter("pipeline", int),
            OpenApiParameter("team", int, description="ID do supervisor: negócios dele e da equipe direta"),
        ],
        responses=OpenApiTypes.OBJECT,
    )
    def get(self, request):
        try:
            return Response(dashboard.build(request.query_params))
        except dashboard.DashboardError as exc:
            raise serializers.ValidationError(exc.errors) from exc


class WebhookEndpointViewSet(viewsets.ModelViewSet):
    """Webhooks de saída (somente Configurador). O segredo HMAC é gerado no servidor."""

    permission_classes = [*BASE, IsConfigurator]
    queryset = WebhookEndpoint.objects.order_by("id")
    serializer_class = WebhookEndpointSerializer


class WebhookDeliveryViewSet(viewsets.ReadOnlyModelViewSet):
    """Histórico de entregas (mais recentes primeiro) e reenvio manual."""

    permission_classes = [*BASE, IsConfigurator]
    serializer_class = WebhookDeliverySerializer

    @extend_schema(parameters=[OpenApiParameter("endpoint", int), OpenApiParameter("success", bool)])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = WebhookDelivery.objects.all()
        params = self.request.query_params
        if endpoint := params.get("endpoint"):
            qs = qs.filter(endpoint_id=endpoint)
        if params.get("success") in ("true", "false"):
            qs = qs.filter(success=params["success"] == "true")
        return qs

    @extend_schema(request=None, responses=WebhookDeliverySerializer)
    @action(detail=True, methods=["post"])
    def resend(self, request, pk=None):
        """Agenda uma nova tentativa para agora (o worker envia em segundos)."""
        delivery = self.get_object()
        schedule_resend(delivery)
        delivery.refresh_from_db()
        return Response(WebhookDeliverySerializer(delivery).data)


class InboundMessageView(APIView):
    """Recebe uma mensagem de outro sistema (ex.: simple-whatsapp-api). Exige o papel Desenvolvedor."""

    permission_classes = [permissions.IsAuthenticated, IsDeveloper]

    @extend_schema(request=InboundMessageSerializer, responses={200: InboundResultSerializer, 201: InboundResultSerializer})
    def post(self, request):
        serializer = InboundMessageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = {**serializer.validated_data, "raw_payload": request.data}
        activity, created, contact_created = ingest_message(data)
        body = {
            "activity_id": activity.id,
            "contact_id": activity.contact_id,
            "created": created,
            "contact_created": contact_created,
        }
        return Response(body, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)
