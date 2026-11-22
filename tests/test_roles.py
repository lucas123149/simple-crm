import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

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


def test_seller_token_is_rejected(stages):
    seller = make_user("vend", "Vendedores")
    token = Token.objects.create(user=seller)
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
    assert api.get("/api/v1/deals/").status_code == 403
    assert api.post("/api/v1/inbound/messages/", {"from": "+5511900000000"}, format="json").status_code == 403


def test_developer_api_tokens(stages):
    dev = make_user("dev", "Desenvolvedores")
    session = APIClient()
    session.force_login(dev)
    assert session.post("/api/v1/me/token/").status_code == 201
    token = Token.objects.get(user=dev)
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
    assert api.get("/api/v1/deals/").status_code == 200
    assert api.post("/api/v1/deals/", {"title": "via API", "stage": stages[0].id}, format="json").status_code == 201
    assert api.post("/api/v1/tags/", {"name": "x"}, format="json").status_code == 403  # sem configurador
    assert api.get("/api/v1/deals/export/").status_code == 403  # sem supervisor
    assert api.post("/api/v1/inbound/messages/", {"from": "+5511900000000"}, format="json").status_code == 201
    assert session.delete("/api/v1/me/token/").status_code == 204
    assert api.get("/api/v1/deals/").status_code == 401


def test_superuser_has_everything():
    root = APIClient()
    root.force_login(get_user_model().objects.create_superuser("root", password="x"))
    for url in ["/api/v1/reports/deals/", "/api/v1/dashboard/", "/api/v1/webhooks/", "/api/v1/me/token/"]:
        assert root.get(url).status_code == 200, url
    assert root.post("/api/v1/tags/", {"name": "t"}, format="json").status_code == 201
