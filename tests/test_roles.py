import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from crm.models import Deal
from crm.roles import GROUPS, ensure_groups
from tests.conftest import make_user

pytestmark = pytest.mark.django_db


def group_perms(name):
    return sorted(Group.objects.get(name=name).permissions.values_list("codename", flat=True))


def test_groups_and_permissions():
    assert group_perms("Vendedores") == ["role_seller"]
    assert group_perms("Supervisores") == ["role_seller", "role_supervisor"]
    assert group_perms("Configuradores") == ["role_configurator", "role_seller"]
    assert group_perms("Desenvolvedores") == ["role_developer", "role_seller"]
    for codenames in GROUPS.values():
        assert "role_seller" in codenames


def test_new_user_is_seller_by_default():
    user = get_user_model().objects.create_user("novo", password="x")
    assert list(user.groups.values_list("name", flat=True)) == ["Vendedores"]
    assert user.has_perm("crm.role_seller") and not user.has_perm("crm.role_supervisor")


def test_legacy_managers_group_moves_to_configurators():
    user = make_user("antigo")
    legacy = Group.objects.create(name="Gestores")
    legacy.user_set.add(user)
    ensure_groups()
    ensure_groups()  # idempotente
    assert not Group.objects.filter(name="Gestores").exists()
    assert user.groups.filter(name="Configuradores").exists()


def test_seller_works_deals_but_no_reports_config_or_api(client, stages):
    seller = make_user("vend", "Vendedores")
    client.force_login(seller)
    page = client.get("/funil/").content.decode()
    assert "Novo negócio" in page
    assert "Relatórios" not in page and "Configurações" not in page and "Desenvolvedor" not in page
    resp = client.post("/negocios/novo/", {"pipeline": stages[0].pipeline_id, "title": "Venda", "stage": stages[0].id})
    assert resp.status_code == 302
    deal = Deal.objects.get(title="Venda")
    assert client.post("/funil/mover/", {"deal": deal.id, "stage": stages[3].id}).status_code == 204
    assert client.post(f"/negocios/{deal.id}/ganhar/").status_code == 302
    for url in ["/relatorios/", "/relatorios/csv/", "/config/", "/config/tags/", "/config/webhooks/", "/config/api/", "/config/ia/"]:
        assert client.get(url).status_code == 403, url
    token = Token.objects.create(user=seller)
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
    assert api.get("/api/v1/deals/").status_code == 403
    assert api.post("/api/v1/inbound/messages/", {"from": "+5511900000000"}, format="json").status_code == 403


def test_user_without_seller_cannot_create_or_move(client, stages):
    user = make_user("leitor")
    user.groups.clear()
    client.force_login(user)
    deal = Deal.objects.create(title="Venda", stage=stages[0], owner=user)
    page = client.get("/funil/").content.decode()
    assert "Novo negócio" not in page and 'data-can-move=""' in page
    assert client.post("/negocios/novo/", {"pipeline": stages[0].pipeline_id, "title": "X"}).status_code == 403
    assert client.post("/funil/mover/", {"deal": deal.id, "stage": stages[1].id}).status_code == 403
    assert client.post(f"/negocios/{deal.id}/editar/", {"title": "Y"}).status_code == 403
    assert client.post(f"/negocios/{deal.id}/nota/", {"text": "oi"}).status_code == 403
    html = client.get(f"/negocios/{deal.id}/", HTTP_HX_REQUEST="true").content.decode()
    assert "Salvar alterações" not in html and "só leitura" in html


def test_supervisor_sees_reports_only(client):
    sup = make_user("sup", "Supervisores")
    client.force_login(sup)
    page = client.get("/funil/").content.decode()
    assert "Relatórios" in page and "Configurações" not in page
    assert client.get("/relatorios/").status_code == 200
    assert client.get("/relatorios/csv/").status_code == 200
    assert client.get("/config/").status_code == 403


def test_configurator_edits_config_only(client):
    conf = make_user("conf", "Configuradores")
    client.force_login(conf)
    page = client.get("/funil/").content.decode()
    assert "Configurações" in page and "Relatórios" not in page
    for url in ["/config/", "/config/tags/", "/config/origens/", "/config/webhooks/"]:
        assert client.get(url).status_code == 200, url
    assert client.get("/config/ia/").status_code == 403
    assert client.get("/relatorios/").status_code == 403


def test_developer_api_tokens_and_ai(client, stages):
    dev = make_user("dev", "Desenvolvedores")
    client.force_login(dev)
    assert "Desenvolvedor" in client.get("/funil/").content.decode()
    assert client.get("/config/ia/").status_code == 200
    assert client.get("/config/").status_code == 403
    client.post("/config/api/", {"action": "generate"})
    token = Token.objects.get(user=dev)
    assert token.key in client.get("/config/api/").content.decode()
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
    assert api.get("/api/v1/deals/").status_code == 200
    assert api.post("/api/v1/deals/", {"title": "via API", "stage": stages[0].id}, format="json").status_code == 201
    assert api.post("/api/v1/tags/", {"name": "x"}, format="json").status_code == 403  # sem configurador
    assert api.get("/api/v1/deals/export/").status_code == 403  # sem supervisor
    assert api.post("/api/v1/inbound/messages/", {"from": "+5511900000000"}, format="json").status_code == 201
    client.post("/config/api/", {"action": "revoke"})
    assert api.get("/api/v1/deals/").status_code == 401


def test_superuser_has_everything(client):
    root = get_user_model().objects.create_superuser("root", password="x")
    client.force_login(root)
    page = client.get("/funil/").content.decode()
    assert all(t in page for t in ("Relatórios", "Configurações", "Desenvolvedor"))
    for url in ["/relatorios/", "/config/", "/config/api/", "/config/ia/"]:
        assert client.get(url).status_code == 200, url
