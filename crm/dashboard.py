"""Painel: KPIs do período contra o período anterior, série diária/semanal e quebras.

Período [from, to] em dias inteiros no fuso do servidor (TIME_ZONE). O anterior tem o
mesmo número de dias e termina no dia anterior a `from`.
"""

from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.contrib.auth import get_user_model
from django.db.models import Count, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone
from django.utils.translation import gettext as _

from .models import PUBLIC_LEAD_CHANNEL, Campaign, CampaignVisit, Deal, Source
from .reports import team_filter
from .serializers import user_ref

DEFAULT_DAYS = 30
WEEKLY_AFTER_DAYS = 92
MAX_DAYS = 3660


class DashboardError(ValueError):
    def __init__(self, errors):
        super().__init__(errors)
        self.errors = errors


def money(value):
    return f"{value or 0:.2f}"


def parse_params(params):
    """Valida from/to/pipeline/team. Devolve (start, end, pipeline_id, team_id) ou levanta DashboardError."""
    errors = {}
    dates = {}
    for name in ("from", "to"):
        raw = (params.get(name) or "").strip()
        if raw:
            try:
                dates[name] = date.fromisoformat(raw)
            except ValueError:
                errors[name] = [_("Use a data no formato AAAA-MM-DD.")]
    ids = {}
    for name in ("pipeline", "team"):
        raw = (params.get(name) or "").strip()
        if raw and not raw.isdigit():
            errors[name] = [_("Informe um ID numérico.")]
        ids[name] = int(raw) if raw.isdigit() else None
    if errors:
        raise DashboardError(errors)
    end = dates.get("to") or timezone.localdate()
    start = dates.get("from") or end - timedelta(days=DEFAULT_DAYS - 1)
    if end < start:
        raise DashboardError({"to": [_("A data final não pode ser antes da inicial.")]})
    if (end - start).days + 1 > MAX_DAYS:
        raise DashboardError({"from": [_("O período pode ter no máximo %(days)s dias.") % {"days": MAX_DAYS}]})
    return start, end, ids["pipeline"], ids["team"]


def _period(base, start, end):
    created = base.filter(created_at__date__range=(start, end))
    closed = base.filter(closed_at__date__range=(start, end))
    won = closed.filter(status=Deal.Status.WON)
    return created, won, closed.filter(status=Deal.Status.LOST)


def _kpis(base, start, end):
    created, won, lost = _period(base, start, end)
    totals = won.aggregate(n=Count("id"), value=Sum("value"), recurring=Sum("recurring_value"))
    lost_n = lost.count()
    closed = totals["n"] + lost_n
    rate = (Decimal(totals["n"] * 100) / closed).quantize(Decimal("0.01"), ROUND_HALF_UP) if closed else Decimal("0")
    return {
        "new_deals": created.count(),
        "won_deals": totals["n"],
        "won_value": money(totals["value"]),
        "new_recurring": money(totals["recurring"]),
        "conversion_rate": f"{rate:.2f}",
    }


def _series(base, start, end, step):
    days = (end - start).days + 1
    size = (days + step - 1) // step
    points = [
        {"date": (start + timedelta(days=i * step)).isoformat(), "new_deals": 0, "won_deals": 0, "won_value": Decimal(0)}
        for i in range(size)
    ]
    created, won, _lost = _period(base, start, end)
    for row in created.annotate(d=TruncDate("created_at")).order_by().values("d").annotate(n=Count("id")):
        points[(row["d"] - start).days // step]["new_deals"] += row["n"]
    for row in won.annotate(d=TruncDate("closed_at")).order_by().values("d").annotate(n=Count("id"), v=Sum("value")):
        point = points[(row["d"] - start).days // step]
        point["won_deals"] += row["n"]
        point["won_value"] += row["v"] or 0
    for point in points:
        point["won_value"] = money(point["won_value"])
    return points


def _breakdown(created, won, field, names, empty_name, include_empty=True):
    rows = {}

    def row(key):
        if key not in rows:
            rows[key] = {"id": key, "name": names.get(key, empty_name), "deals": 0, "won": 0, "won_value": Decimal(0)}
        return rows[key]

    for item in created.order_by().values(field).annotate(n=Count("id")):
        row(item[field])["deals"] = item["n"]
    for item in won.order_by().values(field).annotate(n=Count("id"), v=Sum("value")):
        r = row(item[field])
        r["won"], r["won_value"] = item["n"], item["v"] or Decimal(0)
    if not include_empty:
        rows.pop(None, None)
    ordered = sorted(rows.values(), key=lambda r: (-r["won_value"], -r["deals"], str(r["name"])))
    for r in ordered:
        r["won_value"] = money(r["won_value"])
    return ordered


def build(params):
    start, end, pipeline_id, team_id = parse_params(params)
    days = (end - start).days + 1
    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=days - 1)
    step = 7 if days > WEEKLY_AFTER_DAYS else 1

    base = Deal.objects.all()
    if pipeline_id:
        base = base.filter(pipeline_id=pipeline_id)
    if team_id:
        base = base.filter(team_filter(team_id))

    current, previous = _kpis(base, start, end), _kpis(base, prev_start, prev_end)
    created, won, _lost = _period(base, start, end)

    def ids(field):
        return (set(created.values_list(field, flat=True)) | set(won.values_list(field, flat=True))) - {None}

    owner_names = {u.pk: user_ref(u)["name"] for u in get_user_model().objects.filter(pk__in=ids("owner"))}
    source_names = dict(Source.objects.filter(pk__in=ids("source")).values_list("id", "name"))

    by_campaign = _breakdown(created, won, "campaign", {}, "", include_empty=False)
    visits = dict(
        CampaignVisit.objects.filter(day__range=(start, end)).order_by().values("campaign")
        .annotate(n=Count("id")).values_list("campaign", "n")
    )
    leads = dict(
        created.filter(activities__channel=PUBLIC_LEAD_CHANNEL).order_by().values("campaign")
        .annotate(n=Count("id", distinct=True)).values_list("campaign", "n")
    )
    known = {r["id"] for r in by_campaign}
    for campaign_id in set(visits) - known:
        by_campaign.append({"id": campaign_id, "name": "", "deals": 0, "won": 0, "won_value": "0.00"})
    campaigns = {c.pk: c for c in Campaign.objects.filter(pk__in=[r["id"] for r in by_campaign])}
    for r in by_campaign:
        campaign = campaigns[r["id"]]
        r.update(name=campaign.name, code=campaign.code, visits=visits.get(r["id"], 0), leads=leads.get(r["id"], 0))
    by_campaign.sort(key=lambda r: (-Decimal(r["won_value"]), -r["deals"], -r["visits"], r["name"]))

    return {
        "period": {"from": start.isoformat(), "to": end.isoformat(), "days": days},
        "previous_period": {"from": prev_start.isoformat(), "to": prev_end.isoformat()},
        "granularity": "week" if step == 7 else "day",
        "filters": {"pipeline": pipeline_id, "team": team_id},
        "kpis": {name: {"current": current[name], "previous": previous[name]} for name in current},
        "series": _series(base, start, end, step),
        "previous_series": _series(base, prev_start, prev_end, step),
        "by_owner": _breakdown(created, won, "owner", owner_names, _("Sem responsável")),
        "by_source": _breakdown(created, won, "source", source_names, _("Sem origem")),
        "by_campaign": by_campaign,
    }
