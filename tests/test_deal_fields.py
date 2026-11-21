import json
from unittest import mock

import pytest

from crm.models import Deal, Source, WebhookEndpoint

pytestmark = pytest.mark.django_db


def test_api_deal_lead_fields(api, stages):
    resp = api.post(
        "/api/v1/deals/",
        {
            "title": "Plano 1 giga",
            "stage": stages[0].id,
            "source": "Instagram",
            "phone": "+55 11 98888-0000",
            "email": "lead@exemplo.com",
            "value": "150.00",
            "recurring_value": "129.90",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.content
    data = resp.json()
    assert data["source"] == "Instagram" and data["phone"] == "+5511988880000"
    assert data["recurring_value"] == "129.90" and data["value"] == "150.00"
    assert Source.objects.filter(name="Instagram").exists()
    assert api.get("/api/v1/deals/?source=Instagram").json()["count"] == 1
    assert api.get("/api/v1/sources/").json()["count"] == 1

    bad = api.post("/api/v1/deals/", {"title": "x", "stage": stages[0].id, "phone": "123"}, format="json")
    assert bad.status_code == 400
    # valores são opcionais
    ok = api.post("/api/v1/deals/", {"title": "sem valor", "stage": stages[0].id}, format="json")
    assert ok.json()["value"] == "0.00" and ok.json()["recurring_value"] == "0.00"


def test_webhook_payload_has_lead_fields(stages, django_capture_on_commit_callbacks):
    WebhookEndpoint.objects.create(url="https://h.test/", events=["deal.created"])
    source = Source.objects.create(name="Site")
    with mock.patch("crm.webhooks.requests.post", return_value=mock.Mock(status_code=200, text="ok")) as post:
        with django_capture_on_commit_callbacks(execute=True):
            Deal.objects.create(
                title="Venda", stage=stages[0], source=source, phone="+5511900000000", email="a@b.com",
                recurring_value="99.90",
            )
    data = json.loads(post.call_args.kwargs["data"])["data"]
    assert data["source"] == "Site" and data["phone"] == "+5511900000000" and data["email"] == "a@b.com"
    assert data["recurring_value"] == "99.90" and data["status"] == "open"
