"""Campanhas (atribuição), visitas e captura pública de leads."""

from datetime import timedelta

import pytest
from django.core.cache import cache
from django.utils import timezone
from rest_framework.test import APIClient

from crm.models import Activity, Campaign, CampaignVisit, Contact, Deal, Source
from tests.conftest import make_user

pytestmark = pytest.mark.django_db
LEADS = "/api/v1/public/leads/"


@pytest.fixture(autouse=True)
def public_on(settings):
    settings.PUBLIC_LEADS_ENABLED = True
    cache.clear()  # contadores do throttle
    yield
    cache.clear()


def session(user, lang="pt-BR"):
    client = APIClient(HTTP_ACCEPT_LANGUAGE=lang)
    client.force_login(user)
    return client


def anon(lang="pt-BR", ip="203.0.113.7"):
    return APIClient(HTTP_ACCEPT_LANGUAGE=lang, REMOTE_ADDR=ip)


@pytest.fixture
def campaign(db):
    owner = make_user("dona-da-campanha", "Vendedores")
    return Campaign.objects.create(code="black-friday", name="Black Friday", owner=owner,
                                   source=Source.objects.create(name="Instagram"))


def visit(client, code="black-friday"):
    return client.post(f"/api/v1/public/campaigns/{code}/visit/")


# CRUD e permissões ---------------------------------------------------------------------


def test_crud_is_configurator_only_but_everyone_logged_in_can_read(manager, user, campaign):
    seller = session(user)
    assert seller.get("/api/v1/campaigns/").status_code == 200
    assert seller.post("/api/v1/campaigns/", {"code": "x", "name": "X"}, format="json").status_code == 403
    assert seller.patch(f"/api/v1/campaigns/{campaign.id}/", {"name": "Y"}, format="json").status_code == 403
    assert APIClient().get("/api/v1/campaigns/").status_code in (401, 403)

    config = session(manager)
    resp = config.post("/api/v1/campaigns/", {"code": "  Natal 2026 ", "name": "Natal", "max_uses": 10}, format="json")
    assert resp.status_code == 201, resp.content
    body = resp.json()
    assert body["code"] == "natal-2026" and body["active"] is True and body["visits"] == 0 and body["leads"] == 0
    assert config.patch(f"/api/v1/campaigns/{body['id']}/", {"active": False}, format="json").json()["active"] is False
    assert config.delete(f"/api/v1/campaigns/{body['id']}/").status_code == 204


@pytest.mark.parametrize(
    ("lang", "dup", "dates"),
    [
        ("pt-BR", "Já existe uma campanha com este código.", "A data final não pode ser antes da inicial."),
        ("en", "A campaign with this code already exists.", "The end date cannot be before the start date."),
        ("es", "Ya existe una campaña con este código.", "La fecha final no puede ser anterior a la inicial."),
    ],
)
def test_campaign_validation_translated(manager, campaign, lang, dup, dates):
    client = session(manager, lang)
    assert client.post("/api/v1/campaigns/", {"code": "BLACK-friday", "name": "x"}, format="json").json()["code"] == [dup]
    resp = client.post("/api/v1/campaigns/", {"code": "c2", "name": "x", "valid_from": "2026-12-10",
                                              "valid_until": "2026-12-01"}, format="json")
    assert resp.json()["valid_until"] == [dates]
    assert client.post("/api/v1/campaigns/", {"code": "!!!", "name": "x"}, format="json").status_code == 400


def test_counters_are_annotated_without_n_plus_one(manager, campaign, stages, django_assert_max_num_queries):
    for i in range(3):
        Campaign.objects.create(code=f"c{i}", name=f"C{i}")
    CampaignVisit.objects.create(campaign=campaign, day=timezone.localdate(), visitor_hash="a" * 64)
    won = Deal.objects.create(title="g", stage=stages[3], campaign=campaign)
    Deal.objects.filter(pk=won.pk).update(status="won")
    client = session(manager)
    with django_assert_max_num_queries(6):
        rows = client.get("/api/v1/campaigns/").json()["results"]
    row = next(r for r in rows if r["code"] == "black-friday")
    assert (row["visits"], row["leads"], row["won"]) == (1, 0, 1)


# Negócio: campo campaign e filtro ------------------------------------------------------


def test_deal_campaign_is_editable_and_filterable(user, supervisor, campaign, stages):
    api = session(user)
    deal = api.post("/api/v1/deals/", {"title": "D", "stage": stages[0].id, "campaign": "Black-Friday"},
                    format="json").json()
    assert deal["campaign"] == {"id": campaign.id, "code": "black-friday", "name": "Black Friday"}
    other = api.post("/api/v1/deals/", {"title": "Sem", "stage": stages[0].id}, format="json").json()
    assert other["campaign"] is None
    assert api.patch(f"/api/v1/deals/{other['id']}/", {"campaign": "nao-existe"}, format="json").status_code == 400
    assert api.patch(f"/api/v1/deals/{deal['id']}/", {"campaign": None}, format="json").json()["campaign"] is None
    api.patch(f"/api/v1/deals/{deal['id']}/", {"campaign": "black-friday"}, format="json")

    assert [d["title"] for d in api.get("/api/v1/deals/?campaign=black-friday").json()["results"]] == ["D"]
    sup = session(supervisor)
    assert [d["title"] for d in sup.get("/api/v1/reports/deals/?campaign=BLACK-FRIDAY").json()["results"]] == ["D"]
    csv_body = sup.get("/api/v1/deals/export/?campaign=black-friday").content.decode("utf-8-sig")
    assert "D" in csv_body and "Sem" not in csv_body


# Endpoints públicos -------------------------------------------------------------------


@pytest.mark.parametrize("lang,msg", [("pt-BR", "A captura pública de leads está desativada."),
                                      ("en", "Public lead capture is disabled."),
                                      ("es", "La captura pública de leads está desactivada.")])
def test_public_endpoints_off_by_flag(settings, campaign, lang, msg):
    settings.PUBLIC_LEADS_ENABLED = False
    client = anon(lang)
    resp = client.post(LEADS, {"name": "A", "phone": "+5511999990000"}, format="json")
    assert resp.status_code == 403 and resp.json() == {"detail": msg}
    assert visit(client).status_code == 403
    assert not Deal.objects.exists() and not CampaignVisit.objects.exists()


def test_config_exposes_public_leads_enabled(settings):
    assert APIClient().get("/api/v1/config/").json()["public_leads_enabled"] is True
    settings.PUBLIC_LEADS_ENABLED = False
    assert APIClient().get("/api/v1/config/").json()["public_leads_enabled"] is False


def test_visit_dedupes_per_ip_and_day_and_never_stores_the_ip(campaign):
    assert visit(anon(ip="198.51.100.1")).json() == {"counted": True}
    assert visit(anon(ip="198.51.100.1")).json() == {"counted": False}
    assert visit(anon(ip="198.51.100.2")).json() == {"counted": True}
    hashes = list(CampaignVisit.objects.values_list("visitor_hash", flat=True))
    assert len(hashes) == 2 and all(len(h) == 64 and "198.51" not in h for h in hashes)
    # outro dia conta de novo (o hash muda com o dia)
    CampaignVisit.objects.update(day=timezone.localdate() - timedelta(days=1))
    assert visit(anon(ip="198.51.100.1")).json() == {"counted": True}


@pytest.mark.parametrize("lang,msg", [("pt-BR", "Campanha não encontrada ou fora do período."),
                                      ("en", "Campaign not found or outside its period."),
                                      ("es", "Campaña no encontrada o fuera de su período.")])
def test_visit_on_unknown_or_closed_campaign_is_404(campaign, lang, msg):
    assert visit(anon(lang), "nope").json() == {"detail": msg}
    Campaign.objects.filter(pk=campaign.pk).update(active=False)
    assert visit(anon(lang)).status_code == 404
    assert not CampaignVisit.objects.exists()


def test_lead_creates_contact_and_deal_attributed_to_campaign(campaign, stages):
    resp = anon().post(LEADS, {"name": "Joana", "phone": "+55 (11) 98888-7777", "email": "j@ex.com",
                               "message": "Quero 500 mega", "campaign": "Black-Friday"}, format="json")
    assert resp.status_code == 201 and resp.json() == {"ok": True}
    deal = Deal.objects.get()
    assert deal.stage == stages[0] and deal.owner == campaign.owner and deal.source == campaign.source
    assert deal.campaign == campaign and deal.contact.phone == deal.phone == "+5511988887777"
    assert deal.title == "Joana" and deal.email == "j@ex.com"
    note = Activity.objects.get(deal=deal)
    assert note.channel == "public_form" and note.text == "Quero 500 mega" and note.kind == "message_in"
    # mesmo telefone reaproveita o contato
    anon(ip="203.0.113.9").post(LEADS, {"name": "Joana 2", "phone": deal.contact.phone}, format="json")
    assert Contact.objects.count() == 1 and Deal.objects.count() == 2
    assert Deal.objects.get(title="Joana 2").campaign is None and Deal.objects.get(title="Joana 2").owner is None


def test_lead_without_pipeline_is_503(db):
    resp = anon().post(LEADS, {"name": "A", "email": "a@b.com"}, format="json")
    assert resp.status_code == 503 and resp.json() == {"detail": "Nenhum funil configurado para receber leads."}


TEXTS = {
    "contact": {"pt-BR": "Informe um telefone ou um e-mail.", "en": "Enter a phone number or an email.",
                "es": "Indica un teléfono o un correo."},
    "invalid": {"pt-BR": "Código de campanha inválido.", "en": "Invalid campaign code.",
                "es": "Código de campaña no válido."},
    "inactive": {"pt-BR": "Esta campanha não está ativa.", "en": "This campaign is not active.",
                 "es": "Esta campaña no está activa."},
    "future": {"pt-BR": "Esta campanha ainda não começou.", "en": "This campaign has not started yet.",
               "es": "Esta campaña aún no ha comenzado."},
    "expired": {"pt-BR": "Esta campanha expirou.", "en": "This campaign has expired.",
                "es": "Esta campaña ha expirado."},
    "full": {"pt-BR": "Esta campanha atingiu o limite de leads.", "en": "This campaign has reached its lead limit.",
             "es": "Esta campaña alcanzó su límite de leads."},
}


@pytest.mark.parametrize("lang", ["pt-BR", "en", "es"])
def test_lead_validation_translated(campaign, stages, lang):
    today = timezone.localdate()
    client = anon(lang)

    def post(**extra):
        cache.clear()
        return client.post(LEADS, {"name": "A", "email": "a@b.com", **extra}, format="json")

    assert post(email="").json() == {"phone": [TEXTS["contact"][lang]]}
    assert post(campaign="nope").json() == {"campaign": [TEXTS["invalid"][lang]]}
    assert post(phone="123").status_code == 400
    Campaign.objects.filter(pk=campaign.pk).update(active=False)
    assert post(campaign="black-friday").json() == {"campaign": [TEXTS["inactive"][lang]]}
    Campaign.objects.filter(pk=campaign.pk).update(active=True, valid_from=today + timedelta(days=1))
    assert post(campaign="black-friday").json() == {"campaign": [TEXTS["future"][lang]]}
    Campaign.objects.filter(pk=campaign.pk).update(valid_from=None, valid_until=today - timedelta(days=1))
    assert post(campaign="black-friday").json() == {"campaign": [TEXTS["expired"][lang]]}
    Campaign.objects.filter(pk=campaign.pk).update(valid_until=today, max_uses=1)  # hoje ainda vale
    assert post(campaign="black-friday").status_code == 201
    assert post(campaign="black-friday").json() == {"campaign": [TEXTS["full"][lang]]}
    assert Deal.objects.filter(campaign=campaign).count() == 1


def test_max_uses_counts_only_public_leads(campaign, stages, user):
    Campaign.objects.filter(pk=campaign.pk).update(max_uses=1)
    session(user).post("/api/v1/deals/", {"title": "manual", "stage": stages[0].id, "campaign": "black-friday"},
                       format="json")
    assert anon().post(LEADS, {"name": "A", "email": "a@b.com", "campaign": "black-friday"},
                       format="json").status_code == 201


def test_honeypot_fakes_success_without_saving(campaign, stages):
    resp = anon().post(LEADS, {"name": "Bot", "email": "bot@x.com", "website": "http://spam"}, format="json")
    assert resp.status_code == 201 and resp.json() == {"ok": True}
    assert not Deal.objects.exists() and not Contact.objects.exists()


def test_rate_limit(settings, campaign, stages):
    from rest_framework.throttling import AnonRateThrottle

    rates = {**settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"], "anon": "3/min"}
    original = AnonRateThrottle.THROTTLE_RATES
    AnonRateThrottle.THROTTLE_RATES = rates
    try:
        client = anon(ip="192.0.2.50")
        codes = [visit(client).status_code for _ in range(4)]
        assert codes == [200, 200, 200, 429]
        assert anon(ip="192.0.2.51").post(LEADS, {"name": "A", "email": "a@b.com"}, format="json").status_code == 201
    finally:
        AnonRateThrottle.THROTTLE_RATES = original
