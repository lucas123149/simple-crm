import json
from unittest import mock

import pytest
from django.core.exceptions import ValidationError
from django.core.management import call_command

from crm.models import Activity, Deal, Stage, WebhookEndpoint

pytestmark = pytest.mark.django_db


def test_win_only_when_stage_allows(user, stages):
    deal = Deal.objects.create(title="Venda", stage=stages[0])
    with pytest.raises(ValidationError):
        deal.mark_won(actor=user)
    deal.stage = stages[3]
    deal.save()
    deal.mark_won(actor=user)
    deal.refresh_from_db()
    assert deal.status == "won" and deal.closed_at is not None
    assert Activity.objects.filter(deal=deal, kind="status_change").exists()
    with pytest.raises(ValidationError):
        deal.mark_won()


def test_lose_requires_reason_and_permission(stages):
    deal = Deal.objects.create(title="Venda", stage=stages[0])
    with pytest.raises(ValidationError):
        deal.mark_lost("sem orçamento")  # "Novo" não permite perda
    deal.stage = stages[1]
    deal.save()
    with pytest.raises(ValidationError):
        deal.mark_lost("  ")
    deal.mark_lost("sem orçamento")
    deal.refresh_from_db()
    assert deal.status == "lost" and deal.lost_reason == "sem orçamento"
    deal.reopen()
    deal.refresh_from_db()
    assert deal.status == "open" and deal.closed_at is None and deal.lost_reason == ""


def test_api_win_lose_reopen(api, user, stages, django_capture_on_commit_callbacks):
    WebhookEndpoint.objects.create(url="https://h.test/", events=["deal.won", "deal.lost"])
    deal = Deal.objects.create(title="Venda", stage=stages[0], owner=user)
    assert api.post(f"/api/v1/deals/{deal.id}/win/").status_code == 400
    assert api.post(f"/api/v1/deals/{deal.id}/lose/", {}, format="json").status_code == 400
    api.post(f"/api/v1/deals/{deal.id}/move/", {"stage": stages[3].id}, format="json")
    with mock.patch("crm.webhooks.requests.post", return_value=mock.Mock(status_code=200, text="ok")) as post:
        with django_capture_on_commit_callbacks(execute=True):
            resp = api.post(f"/api/v1/deals/{deal.id}/win/")
    assert resp.status_code == 200 and resp.json()["status"] == "won"
    assert json.loads(post.call_args.kwargs["data"])["event"] == "deal.won"
    assert api.post(f"/api/v1/deals/{deal.id}/reopen/").json()["status"] == "open"
    resp = api.post(f"/api/v1/deals/{deal.id}/lose/", {"reason": "preço"}, format="json")
    assert resp.json()["status"] == "lost" and resp.json()["lost_reason"] == "preço"
    assert api.get("/api/v1/deals/?status=lost").json()["count"] == 1


def test_ui_win_and_lose_buttons(client, user, stages):
    client.force_login(user)
    deal = Deal.objects.create(title="Negócio XYZ", stage=stages[0], owner=user)
    page = client.get(f"/negocios/{deal.id}/").content.decode()
    assert "Ganhar" not in page and "Perder" not in page
    deal.stage = stages[3]
    deal.save()
    page = client.get(f"/negocios/{deal.id}/").content.decode()
    assert "Ganhar" in page and "Perder" in page
    client.post(f"/negocios/{deal.id}/perder/", {"reason": "concorrente"})
    deal.refresh_from_db()
    assert deal.status == "lost" and deal.lost_reason == "concorrente"
    # Fechados saem do kanban
    assert "Negócio XYZ" not in client.get("/funil/").content.decode()


def test_seed_demo_has_no_outcome_stages():
    call_command("seed_demo")
    assert list(Stage.objects.values_list("name", flat=True)) == ["Novo", "Contato", "Proposta"]
    assert Deal.objects.get(title__startswith="Instalação").status == "won"
