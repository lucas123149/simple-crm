"""GET /api/v1/dashboard/: períodos, KPIs, séries e quebras."""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from crm.models import Activity, Campaign, CampaignVisit, Deal, Profile, Source
from tests.conftest import make_user

pytestmark = pytest.mark.django_db
URL = "/api/v1/dashboard/"
SP = ZoneInfo("America/Sao_Paulo")


def at(day, hour=12):
    return datetime.combine(day, time(hour), tzinfo=SP)


def session(user, lang="pt-BR"):
    client = APIClient(HTTP_ACCEPT_LANGUAGE=lang)
    client.force_login(user)
    return client


def deal(stage, created, status="open", closed=None, value=0, recurring=0, **kw):
    d = Deal.objects.create(title=kw.pop("title", "d"), stage=stage, value=value, recurring_value=recurring, **kw)
    Deal.objects.filter(pk=d.pk).update(created_at=at(created), status=status, closed_at=at(closed) if closed else None)
    return d


@pytest.fixture
def api(supervisor):
    return session(supervisor)


def test_permission_rule_is_the_report_rule(user, supervisor):
    assert session(user).get(URL).status_code == 403
    assert session(supervisor).get(URL).status_code == 200
    assert APIClient().get(URL).status_code in (401, 403)


def test_default_is_last_30_days_including_today(api):
    body = api.get(URL).json()
    today = timezone.localdate()
    assert body["period"] == {"from": (today - timedelta(days=29)).isoformat(), "to": today.isoformat(), "days": 30}
    assert body["previous_period"] == {"from": (today - timedelta(days=59)).isoformat(),
                                       "to": (today - timedelta(days=30)).isoformat()}
    assert body["granularity"] == "day" and len(body["series"]) == len(body["previous_series"]) == 30


def test_kpis_series_and_previous_period(api, stages):
    d1, d10 = date(2026, 11, 1), date(2026, 11, 10)
    s = stages[0]
    deal(s, d1)                                                            # novo
    deal(s, d1, "won", date(2026, 11, 3), value="100.00", recurring="10.00")  # novo + ganho
    deal(s, date(2026, 10, 1), "won", d10, value="50.50", recurring="5.00")   # ganho (criado antes)
    deal(s, date(2026, 11, 2), "lost", date(2026, 11, 4))                  # novo + perdido
    deal(s, date(2026, 10, 25), "won", date(2026, 10, 26), value="30.00")  # período anterior
    deal(s, date(2026, 10, 27), "lost", date(2026, 10, 28))                # período anterior
    deal(s, date(2026, 10, 28), "lost", date(2026, 10, 29))                # período anterior
    deal(s, date(2026, 11, 11))                                            # fora (depois)

    body = api.get(URL, {"from": "2026-11-01", "to": "2026-11-10"}).json()
    assert body["previous_period"] == {"from": "2026-10-22", "to": "2026-10-31"}
    k = body["kpis"]
    assert k["new_deals"] == {"current": 3, "previous": 3}
    assert k["won_deals"] == {"current": 2, "previous": 1}
    assert k["won_value"] == {"current": "150.50", "previous": "30.00"}
    assert k["new_recurring"] == {"current": "15.00", "previous": "0.00"}
    assert k["conversion_rate"] == {"current": "66.67", "previous": "33.33"}  # 2/(2+1), 1/(1+2)

    series = body["series"]
    assert len(series) == 10 and series[0] == {"date": "2026-11-01", "new_deals": 2, "won_deals": 0, "won_value": "0.00"}
    assert series[2] == {"date": "2026-11-03", "new_deals": 0, "won_deals": 1, "won_value": "100.00"}
    assert series[9]["won_value"] == "50.50"
    prev = body["previous_series"]
    assert len(prev) == 10 and prev[0]["date"] == "2026-10-22" and prev[4]["won_value"] == "30.00"


def test_conversion_zero_without_closed_deals(api):
    body = api.get(URL, {"from": "2020-01-01", "to": "2020-01-02"}).json()
    assert body["kpis"]["conversion_rate"] == {"current": "0.00", "previous": "0.00"}


def test_weekly_after_92_days_aligned(api, stages):
    deal(stages[0], date(2026, 1, 8))
    body = api.get(URL, {"from": "2026-01-01", "to": "2026-04-30"}).json()  # 120 dias
    assert body["granularity"] == "week"
    assert len(body["series"]) == len(body["previous_series"]) == 18  # ceil(120 / 7)
    assert body["series"][1] == {"date": "2026-01-08", "new_deals": 1, "won_deals": 0, "won_value": "0.00"}
    assert api.get(URL, {"from": "2026-01-01", "to": "2026-04-02"}).json()["granularity"] == "day"  # 92 dias


def test_day_boundaries_use_server_timezone(api, stages):
    d = deal(stages[0], date(2026, 11, 1))
    Deal.objects.filter(pk=d.pk).update(created_at=datetime(2026, 11, 2, 1, 30, tzinfo=ZoneInfo("UTC")))  # 22:30 em SP
    assert api.get(URL, {"from": "2026-11-01", "to": "2026-11-01"}).json()["kpis"]["new_deals"]["current"] == 1


def test_breakdowns_and_filters(api, stages, supervisor):
    ana, bia = make_user("ana", "Vendedores"), make_user("bia", "Vendedores")
    ana.first_name = "Ana"
    ana.save()
    Profile.objects.create(user=ana, supervisor=supervisor)
    insta = Source.objects.create(name="Instagram")
    bf = Campaign.objects.create(code="bf", name="Black Friday")
    natal = Campaign.objects.create(code="natal", name="Natal")
    d = date(2026, 11, 5)
    lead = deal(stages[0], d, owner=ana, source=insta, campaign=bf)
    Activity.objects.create(deal=lead, kind="message_in", channel="public_form")
    deal(stages[0], d, "won", d, value="200.00", owner=ana, source=insta, campaign=bf)
    deal(stages[0], d, "won", d, value="500.00", owner=bia)
    deal(stages[0], d)
    CampaignVisit.objects.create(campaign=bf, day=d, visitor_hash="a" * 64)
    CampaignVisit.objects.create(campaign=bf, day=d, visitor_hash="b" * 64)
    CampaignVisit.objects.create(campaign=natal, day=d, visitor_hash="c" * 64)
    CampaignVisit.objects.create(campaign=natal, day=date(2026, 1, 1), visitor_hash="d" * 64)  # fora

    body = api.get(URL, {"from": "2026-11-01", "to": "2026-11-10"}).json()
    assert body["by_owner"] == [
        {"id": bia.id, "name": "bia", "deals": 1, "won": 1, "won_value": "500.00"},
        {"id": ana.id, "name": "Ana", "deals": 2, "won": 1, "won_value": "200.00"},
        {"id": None, "name": "Sem responsável", "deals": 1, "won": 0, "won_value": "0.00"},
    ]
    assert body["by_source"] == [
        {"id": None, "name": "Sem origem", "deals": 2, "won": 1, "won_value": "500.00"},
        {"id": insta.id, "name": "Instagram", "deals": 2, "won": 1, "won_value": "200.00"},
    ]
    assert body["by_campaign"] == [
        {"id": bf.id, "name": "Black Friday", "code": "bf", "deals": 2, "won": 1, "won_value": "200.00",
         "visits": 2, "leads": 1},
        {"id": natal.id, "name": "Natal", "code": "natal", "deals": 0, "won": 0, "won_value": "0.00",
         "visits": 1, "leads": 0},
    ]
    team = api.get(URL, {"from": "2026-11-01", "to": "2026-11-10", "team": supervisor.id}).json()
    assert team["kpis"]["new_deals"]["current"] == 2 and [o["name"] for o in team["by_owner"]] == ["Ana"]
    assert team["filters"] == {"pipeline": None, "team": supervisor.id}
    other = api.get(URL, {"from": "2026-11-01", "to": "2026-11-10", "pipeline": 99999}).json()
    assert other["kpis"]["new_deals"]["current"] == 0


@pytest.mark.parametrize(
    "lang,date_msg,order_msg,id_msg",
    [
        ("pt-BR", "Use a data no formato AAAA-MM-DD.", "A data final não pode ser antes da inicial.", "Informe um ID numérico."),
        ("en", "Use the YYYY-MM-DD date format.", "The end date cannot be before the start date.", "Enter a numeric ID."),
        ("es", "Usa la fecha en formato AAAA-MM-DD.", "La fecha final no puede ser anterior a la inicial.",
         "Indica un ID numérico."),
    ],
)
def test_invalid_params_translated(supervisor, lang, date_msg, order_msg, id_msg):
    client = session(supervisor, lang)
    assert client.get(URL, {"from": "2026-13-01"}).json() == {"from": [date_msg]}
    assert client.get(URL, {"from": "2026-11-10", "to": "2026-11-01"}).json() == {"to": [order_msg]}
    assert client.get(URL, {"team": "x", "pipeline": "1a"}).json() == {"pipeline": [id_msg], "team": [id_msg]}
    assert client.get(URL, {"from": "2000-01-01", "to": "2026-01-01"}).status_code == 400
