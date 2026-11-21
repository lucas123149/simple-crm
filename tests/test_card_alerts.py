"""Alertas do card: duplicate_contact no negócio e stale_days no /config/."""

import pytest
from rest_framework.test import APIClient

from crm.models import Contact, Deal

pytestmark = pytest.mark.django_db


@pytest.fixture
def api(user):
    client = APIClient()
    client.force_login(user)
    return client


def test_duplicate_contact_by_email_case_insensitive_and_phone(api, user, supervisor, stages, django_assert_max_num_queries):
    ana = Contact.objects.create(name="Ana", email="Ana@Ex.com", phone="+5511900000001")
    ana2 = Contact.objects.create(name="Ana (outra)", email="ana@ex.com")
    solo = Contact.objects.create(name="Solo", email="solo@ex.com", phone="+5511900000002")
    blank = Contact.objects.create(name="Sem dados")
    Contact.objects.create(name="Também sem dados")  # e-mail/telefone vazios não contam como duplicata
    for contact in (ana, ana2, solo, blank):
        Deal.objects.create(title=contact.name, stage=stages[0], owner=user, contact=contact)
    Deal.objects.create(title="Sem contato", stage=stages[0], owner=user)
    for i in range(5):
        Deal.objects.create(title=f"x{i}", stage=stages[0], owner=user, contact=solo)

    with django_assert_max_num_queries(9):  # 10 negócios (+1 fixo: checar papel Supervisor); com N+1 passaria de 15
        rows = api.get("/api/v1/deals/?page_size=100").json()["results"]
    flags = {d["title"]: d["duplicate_contact"] for d in rows}
    assert flags["Ana"] is True and flags["Ana (outra)"] is True
    assert flags["Solo"] is False and flags["Sem dados"] is False and flags["Sem contato"] is False

    deal = Deal.objects.get(title="Ana")
    assert api.get(f"/api/v1/deals/{deal.id}/").json()["duplicate_contact"] is True
    created = api.post("/api/v1/deals/", {"title": "Novo", "stage": stages[0].id, "contact": ana2.id}, format="json")
    assert created.json()["duplicate_contact"] is True

    sup = APIClient()
    sup.force_login(supervisor)
    report = {d["title"]: d["duplicate_contact"] for d in sup.get("/api/v1/reports/deals/").json()["results"]}
    assert report["Ana"] is True and report["Solo"] is False


def test_phone_duplicate_is_detected_too():
    """O telefone do contato é único no banco; a regra cobre o caso para dados legados/importados."""
    from crm.serializers import duplicate_contact_q

    assert "phone" in str(Deal.objects.annotate(d=duplicate_contact_q()).query)


def test_config_stale_days(settings):
    assert APIClient().get("/api/v1/config/").json()["stale_days"] == 14
    settings.CRM_STALE_DAYS = 7
    assert APIClient().get("/api/v1/config/").json()["stale_days"] == 7
