"""O Django só serve admin, contas, API e mídia; as telas ficam no front React."""

import pytest

pytestmark = pytest.mark.django_db

LEGACY = ["/funil/", "/negocios/novo/", "/negocios/1/", "/perfil/", "/relatorios/", "/relatorios/csv/", "/contatos/",
          "/contatos/1/nota/", "/config/", "/config/api/", "/config/tags/", "/config/webhooks/", "/config/email/"]


def test_root_redirects_to_frontend(client, settings):
    resp = client.get("/")
    assert resp.status_code == 302 and resp["Location"] == settings.FRONTEND_URL


@pytest.mark.parametrize("url", LEGACY)
def test_legacy_screens_are_gone(admin_client, url):
    assert admin_client.get(url).status_code == 404


def test_login_and_logout_go_to_frontend(client, user, settings):
    assert client.get("/contas/login/").status_code == 200
    resp = client.post("/contas/login/", {"username": "vendedor", "password": "senha-de-teste-123"})
    assert resp.status_code == 302 and resp["Location"] == settings.FRONTEND_URL
    resp = client.post("/contas/logout/")
    assert resp.status_code == 302 and resp["Location"] == settings.FRONTEND_URL


def test_admin_password_reset_and_api_still_served(client, admin_client):
    assert client.get("/admin/").status_code == 302
    assert admin_client.get("/admin/").status_code == 200
    assert client.get("/contas/password_reset/").status_code == 200
    assert client.get("/api/v1/config/").status_code == 200
    assert client.get("/api/docs/").status_code == 200
