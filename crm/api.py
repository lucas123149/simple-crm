from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from .inbound import ingest_message
from .models import Activity, Contact, Deal, Pipeline, Source, Stage, Tag
from .phone import normalize_phone
from .permissions import ConfiguratorWrites, IsDeveloper, IsSupervisor, SellerWrites
from .pipeline_form import error_message
from .reports import csv_response, filter_deals
from .serializers import (
    ActivitySerializer,
    ContactSerializer,
    DealSerializer,
    InboundMessageSerializer,
    InboundResultSerializer,
    LoseDealSerializer,
    MoveDealSerializer,
    PipelineSerializer,
    SourceSerializer,
    StageSerializer,
    TagSerializer,
)

TAG_PARAM = OpenApiParameter("tag", str, description="Filtra pelo nome da tag")
SEARCH_PARAM = OpenApiParameter("search", str, description="Busca por texto")


# Toda a API exige o papel Desenvolvedor; escrever em configurações exige também
# Configurador, e em negócios/contatos/atividades, Vendedor.
CONFIG_PERMISSIONS = [permissions.IsAuthenticated, IsDeveloper, ConfiguratorWrites]
SELLER_PERMISSIONS = [permissions.IsAuthenticated, IsDeveloper, SellerWrites]


class TagViewSet(viewsets.ModelViewSet):
    permission_classes = CONFIG_PERMISSIONS
    queryset = Tag.objects.all()
    serializer_class = TagSerializer


class SourceViewSet(viewsets.ModelViewSet):
    permission_classes = CONFIG_PERMISSIONS
    queryset = Source.objects.all()
    serializer_class = SourceSerializer


class PipelineViewSet(viewsets.ModelViewSet):
    permission_classes = CONFIG_PERMISSIONS
    queryset = Pipeline.objects.prefetch_related("stages")
    serializer_class = PipelineSerializer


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

    @extend_schema(
        parameters=[
            TAG_PARAM,
            SEARCH_PARAM,
            OpenApiParameter("pipeline", int),
            OpenApiParameter("stage", int),
            OpenApiParameter("contact", int),
            OpenApiParameter("status", str, enum=["open", "won", "lost"]),
            OpenApiParameter("source", str, description="Nome da origem"),
        ]
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = Deal.objects.select_related("stage", "contact", "source").prefetch_related("tags")
        params = self.request.query_params
        for field in ("pipeline", "stage", "contact"):
            if value := params.get(field):
                qs = qs.filter(**{f"{field}_id": value})
        if tag := params.get("tag"):
            qs = qs.filter(tags__name=tag)
        if source := params.get("source"):
            qs = qs.filter(source__name=source)
        if deal_status := params.get("status"):
            qs = qs.filter(status=deal_status)
        if search := params.get("search"):
            qs = qs.filter(Q(title__icontains=search) | Q(contact__name__icontains=search))
        return qs.distinct()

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
            OpenApiParameter("status", str, enum=["open", "won", "lost"]),
            OpenApiParameter("pipeline", int),
            OpenApiParameter("stage", int),
            OpenApiParameter("tag", str, description="Nome da tag"),
            OpenApiParameter("source", str, description="ID ou nome da origem"),
            OpenApiParameter("date_field", str, enum=["created", "closed"], description="Campo do período (padrão: created)"),
            OpenApiParameter("date_from", str, description="AAAA-MM-DD"),
            OpenApiParameter("date_to", str, description="AAAA-MM-DD"),
        ],
        responses={(200, "text/csv"): str},
    )
    @action(detail=False, methods=["get"], permission_classes=[permissions.IsAuthenticated, IsDeveloper, IsSupervisor])
    def export(self, request):
        """Exporta os negócios filtrados em CSV (mesmo formato do relatório da tela)."""
        return csv_response(filter_deals(request.query_params), "negocios.csv")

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
        for field in ("contact", "deal"):
            if value := self.request.query_params.get(field):
                qs = qs.filter(**{f"{field}_id": value})
        return qs

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class InboundMessageView(APIView):
    """Recebe uma mensagem de outro sistema (ex.: simple-whatsapp-api)."""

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
