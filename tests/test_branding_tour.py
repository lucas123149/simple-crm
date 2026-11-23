"""GET /api/v1/config/ (marca, público) e tour_seen no /me/."""

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from crm.models import Profile

pytestmark = pytest.mark.django_db


def test_config_is_public_with_defaults(settings):
    settings.PUBLIC_LEADS_ENABLED = False  # independe do .env de quem roda os testes
    settings.CRM_STALE_DAYS = 14
    resp = APIClient().get("/api/v1/config/")
    assert resp.status_code == 200
    assert resp.json() == {
        "app_name": "simple-crm", "logo_url": None, "brand_color": "#4F46E5", "currency": "BRL",
        "default_locale": "pt-BR", "login_footer": "", "public_leads_enabled": False,
        "stale_days": 14, "api_docs_url": "/api/docs/",
    }


def test_api_docs_url_opens_the_public_swagger_ui(client):
    url = APIClient().get("/api/v1/config/").json()["api_docs_url"]
    assert url == "/api/docs/"
    page = client.get(url)  # sem login
    assert page.status_code == 200 and 'url: "/api/schema/"' in page.content.decode()
    assert client.get("/api/schema/").status_code == 200


def test_public_schema_matches_the_logged_in_one(client, admin_client):
    """O schema sem login não pode perder operações (ex.: /activities/ caía para "No response body")."""
    anon = client.get("/api/schema/?format=json").json()
    assert "Activity" in anon["components"]["schemas"]
    assert anon == admin_client.get("/api/schema/?format=json").json()


def test_config_from_settings_and_invalid_values_fall_back(settings):
    settings.BRAND = {
        "app_name": "TurboCRM", "logo_url": "https://exemplo.com/logo.svg", "brand_color": "#FF6600",
        "currency": "usd", "default_locale": "en", "login_footer": "© Turbo",
    }
    data = APIClient().get("/api/v1/config/").json()
    assert data["app_name"] == "TurboCRM" and data["brand_color"] == "#FF6600" and data["default_locale"] == "en"
    assert data["currency"] == "USD"
    settings.BRAND = {"brand_color": "laranja", "currency": "reais", "logo_url": ""}
    data = APIClient().get("/api/v1/config/").json()
    assert data["brand_color"] == "#4F46E5" and data["currency"] == "BRL" and data["logo_url"] is None


def test_tour_seen_defaults_false_and_persists(user):
    api = APIClient()
    api.force_login(user)
    assert not Profile.objects.filter(user=user).exists()
    assert api.get("/api/v1/me/").json()["tour_seen"] is False
    resp = api.patch("/api/v1/me/", {"tour_seen": True}, format="json")
    assert resp.status_code == 200 and resp.json()["tour_seen"] is True
    assert Profile.objects.get(user=user).tour_seen is True
    assert api.get("/api/v1/me/").json()["tour_seen"] is True
    assert api.patch("/api/v1/me/", {"first_name": "Ana"}, format="json").json()["tour_seen"] is True
    assert api.patch("/api/v1/me/", {"tour_seen": "talvez"}, format="json").status_code == 400
    new = get_user_model().objects.create_user("novo", password="senha-de-teste-123")
    api.force_login(new)
    assert api.get("/api/v1/me/").json()["tour_seen"] is False
