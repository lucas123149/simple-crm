"""Relatório de negócios: filtros compartilhados pela tela, pelo CSV e pela API."""

import csv
from collections import Counter
from datetime import date

from django.db.models import F, Q
from django.http import HttpResponse
from django.utils import timezone
from django.utils.translation import gettext as _

from .models import Deal, FormField

FILTER_PARAMS = ["status", "pipeline", "stage", "tag", "source", "date_field", "date_from", "date_to", "team", "campaign"]
ORDERING_FIELDS = ["title", "value", "recurring_value", "created_at", "closed_at", "status", "updated_at"]
DEFAULT_ORDERING = "-created_at"


class InvalidOrdering(ValueError):
    """`ordering` com campo desconhecido; a mensagem já vem traduzida."""


def _date(value):
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        return None


def team_filter(supervisor_id):
    """Equipe = o próprio supervisor + quem tem ele como supervisor direto (um nível)."""
    return Q(owner_id=supervisor_id) | Q(owner__profile__supervisor_id=supervisor_id)


def filter_deals(params):
    """Aplica os filtros de `params` (GET da tela ou query string da API).

    status: open|won|lost · pipeline/stage: id · tag: nome · source: id ou nome ·
    date_field: created (padrão) ou closed · date_from/date_to: AAAA-MM-DD (inclusive) ·
    campaign: código da campanha · team: id do supervisor (negócios dele e de quem tem ele como supervisor direto).
    """
    qs = Deal.objects.select_related("pipeline", "stage", "contact", "source", "owner", "campaign").prefetch_related(
        "tags"
    )
    if params.get("status") in Deal.Status.values:
        qs = qs.filter(status=params["status"])
    for name in ("pipeline", "stage"):
        if str(params.get(name, "")).isdigit():
            qs = qs.filter(**{f"{name}_id": params[name]})
    if tag := params.get("tag"):
        qs = qs.filter(tags__name=tag)
    if source := params.get("source"):
        qs = qs.filter(source_id=source) if str(source).isdigit() else qs.filter(source__name=source)
    if campaign := params.get("campaign"):
        qs = qs.filter(campaign__code=str(campaign).strip().lower())
    if str(params.get("team", "")).isdigit():
        qs = qs.filter(team_filter(params["team"]))
    field = "closed_at" if params.get("date_field") == "closed" else "created_at"
    if start := _date(params.get("date_from")):
        qs = qs.filter(**{f"{field}__date__gte": start})
    if end := _date(params.get("date_to")):
        qs = qs.filter(**{f"{field}__date__lte": end})
    return qs.distinct().order_by("-created_at", "-id")


def order_deals(qs, ordering=None):
    """Ordena por um campo de ORDERING_FIELDS (prefixo "-" = decrescente; vazio = -created_at).

    Empates saem pelo id no mesmo sentido; closed_at vazio (negócio aberto) fica sempre no fim.
    """
    ordering = (ordering or "").strip() or DEFAULT_ORDERING
    name = ordering.removeprefix("-")
    if name not in ORDERING_FIELDS:
        raise InvalidOrdering(
            _("Ordenação inválida: “%(value)s”. Use um destes campos (com “-” na frente para decrescente): %(fields)s.")
            % {"value": ordering, "fields": ", ".join(ORDERING_FIELDS)}
        )
    if ordering.startswith("-"):
        return qs.order_by(F(name).desc(nulls_last=True), "-id")
    return qs.order_by(F(name).asc(nulls_last=True), "id")


def _money(value):
    return f"{value:.2f}".replace(".", ",")


def _dt(value):
    return timezone.localtime(value).strftime("%d/%m/%Y %H:%M") if value else ""


def _answer(field, value):
    if value is None:
        return ""
    if field.type == FormField.Type.BOOL:
        return "Sim" if value is True else "Não"
    if field.type == FormField.Type.DATE:
        d = _date(value)
        return d.strftime("%d/%m/%Y") if d else value
    if field.type == FormField.Type.NUMBER:
        return str(value).replace(".", ",")
    return value


HEADERS = [
    "ID", "Título", "Funil", "Etapa", "Status", "Contato", "Empresa", "Telefone principal", "E-mail principal",
    "Origem", "Tags", "Valor da venda", "Valor recorrente (mensal)", "Responsável", "Criado em", "Fechado em",
    "Motivo da perda",
]


def csv_response(deals, filename="negocios.csv"):
    """CSV em UTF-8 com BOM e ';' (abre direto no Excel em pt-BR), com as respostas do formulário do funil."""
    deals = list(deals)
    fields = list(
        FormField.objects.filter(pipeline_id__in={d.pipeline_id for d in deals}).select_related("pipeline")
    )
    repeated = Counter(f.label for f in fields)
    field_headers = [f.label if repeated[f.label] == 1 else f"{f.label} ({f.pipeline.name})" for f in fields]

    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    response.write("\ufeff")
    writer = csv.writer(response, delimiter=";")
    writer.writerow(HEADERS + field_headers)
    for d in deals:
        row = [
            d.id, d.title, d.pipeline.name, d.stage.name, d.get_status_display(),
            d.contact.name if d.contact else "", d.contact.company if d.contact else "", d.phone, d.email,
            d.source.name if d.source else "", ", ".join(t.name for t in d.tags.all()),
            _money(d.value), _money(d.recurring_value), d.owner.get_username() if d.owner else "",
            _dt(d.created_at), _dt(d.closed_at), d.lost_reason,
        ]
        row += [_answer(f, d.form_data.get(f.key)) if f.pipeline_id == d.pipeline_id else "" for f in fields]
        writer.writerow(row)
    return response
