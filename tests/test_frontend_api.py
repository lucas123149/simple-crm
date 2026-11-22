"""API usada pelo frontend (sessão + CSRF): login, /me, perfil, papéis por rota e configurações."""

import pytest
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from crm.models import Deal, FormField, WebhookDelivery, WebhookEndpoint
from tests.conftest import make_user
from tests.conftest import image_file

pytestmark = pytest.mark.django_db
PASSWORD = "senha-de-teste-123"


@pytest.fixture(autouse=True)
def media(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path


def session(user):
    client = APIClient()
    client.force_login(user)
    return client


def test_session_login_requires_csrf_and_returns_roles(user):
    client = APIClient(enforce_csrf_checks=True)
    data = {"username": "vendedor", "password": PASSWORD}
    assert client.post("/api/v1/auth/login/", data, format="json").status_code == 403  # sem CSRF

    csrf = client.get("/api/v1/auth/csrf/").cookies["csrftoken"].value
    bad = client.post("/api/v1/auth/login/", {**data, "password": "x"}, format="json", HTTP_X_CSRFTOKEN=csrf)
    assert bad.status_code == 400 and bad.json()["detail"] == "Usuário ou senha inválidos."

    resp = client.post("/api/v1/auth/login/", data, format="json", HTTP_X_CSRFTOKEN=csrf)
    assert resp.status_code == 200
    assert resp.json()["roles"] == {"seller": True, "supervisor": False, "configurator": False, "developer": False}

    csrf = client.cookies["csrftoken"].value  # o login gira o token
    me = client.get("/api/v1/me/").json()
    assert me["username"] == "vendedor" and me["avatar"] is None
    assert client.patch("/api/v1/me/", {"first_name": "Ana"}, format="json").status_code == 403  # escrita sem CSRF
    assert client.patch("/api/v1/me/", {"first_name": "Ana"}, format="json", HTTP_X_CSRFTOKEN=csrf).json()["name"] == "Ana"

    assert client.post("/api/v1/auth/logout/", HTTP_X_CSRFTOKEN=csrf).status_code == 204
    assert client.get("/api/v1/me/").status_code in (401, 403)


def test_session_does_not_need_developer_but_token_does(user, stages):
    api = session(user)
    assert api.get("/api/v1/deals/").status_code == 200
    assert api.get("/api/v1/pipelines/").status_code == 200  # leitura de cadastros: qualquer logado
    assert api.post("/api/v1/deals/", {"title": "Front", "stage": stages[0].id}, format="json").status_code == 201
    assert api.post("/api/v1/inbound/messages/", {"from": "+5511900000000"}, format="json").status_code == 403

    token = APIClient()
    token.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.create(user=user).key}")
    assert token.get("/api/v1/me/").status_code == 403


def test_role_matrix_on_session(stages):
    deal = Deal.objects.create(title="X", stage=stages[0])
    nobody = make_user("sem-papel")
    nobody.groups.clear()  # tira até o papel Vendedor, dado por padrão
    viewer = session(nobody)
    assert viewer.get("/api/v1/deals/").status_code == 200
    assert viewer.post(f"/api/v1/deals/{deal.id}/move/", {"stage": stages[1].id}, format="json").status_code == 403

    seller = session(make_user("v2", "Vendedores"))
    assert seller.get("/api/v1/reports/deals/").status_code == 403
    assert seller.get("/api/v1/webhooks/").status_code == 403
    assert seller.post("/api/v1/tags/", {"name": "t"}, format="json").status_code == 403
    assert seller.get("/api/v1/me/token/").status_code == 403

    supervisor = session(make_user("s2", "Supervisores"))
    assert supervisor.get("/api/v1/reports/deals/").status_code == 200
    assert supervisor.get("/api/v1/deals/export/").status_code == 200

    configurator = session(make_user("c2", "Configuradores"))
    assert configurator.post("/api/v1/tags/", {"name": "t"}, format="json").status_code == 201
    assert configurator.get("/api/v1/webhooks/").status_code == 200
    assert configurator.get("/api/v1/reports/deals/").status_code == 403

    developer = session(make_user("d2", "Desenvolvedores"))
    key = developer.post("/api/v1/me/token/").json()["key"]
    assert developer.delete("/api/v1/me/token/").status_code == 204
    assert not Token.objects.filter(key=key).exists()


def test_deal_actions_and_timeline(user, stages):
    api = session(user)
    deal = api.post("/api/v1/deals/", {"title": "Plano", "stage": stages[0].id, "value": "99.90"}, format="json").json()
    assert deal["owner_name"] == "vendedor" and deal["contact_name"] is None
    assert api.post(f"/api/v1/deals/{deal['id']}/move/", {"stage": stages[3].id}, format="json").status_code == 200
    assert api.post(f"/api/v1/deals/{deal['id']}/win/").json()["status"] == "won"
    assert api.post(f"/api/v1/deals/{deal['id']}/reopen/").json()["status"] == "open"
    lost = api.post(f"/api/v1/deals/{deal['id']}/lose/", {}, format="json")
    assert lost.status_code == 400 and "reason" in lost.json()
    assert api.post(f"/api/v1/deals/{deal['id']}/lose/", {"reason": "preço"}, format="json").json()["status"] == "lost"
    note = api.post("/api/v1/activities/", {"deal": deal["id"], "kind": "note", "text": "ligar"}, format="json")
    assert note.status_code == 201 and note.json()["author_name"] == "vendedor"
    timeline = api.get(f"/api/v1/activities/?deal={deal['id']}").json()["results"]
    assert {"note", "stage_change", "status_change"} <= {a["kind"] for a in timeline}
    assert api.get("/api/v1/deals/?status=open&page_size=500").json()["count"] == 0
    assert api.get("/api/v1/users/").json()["results"][0]["username"] == "vendedor"


def test_profile_email_password_and_avatar(user, settings):
    api = session(user)
    wrong = api.post("/api/v1/me/email/", {"email": "a@b.com", "current_password": "x"}, format="json")
    assert wrong.status_code == 400 and wrong.json() == {"current_password": ["Senha atual incorreta."]}
    assert api.post("/api/v1/me/email/", {"email": "a@b.com", "current_password": PASSWORD}, format="json").json()["email"] == "a@b.com"

    weak = api.post("/api/v1/me/password/", {"current_password": PASSWORD, "new_password": "123"}, format="json")
    assert weak.status_code == 400 and "new_password" in weak.json()
    ok = api.post("/api/v1/me/password/", {"current_password": PASSWORD, "new_password": "Outra-senha-forte-9"}, format="json")
    assert ok.status_code == 204 and api.get("/api/v1/me/").status_code == 200  # continua logado
    user.refresh_from_db()
    assert user.check_password("Outra-senha-forte-9")

    bad = api.post("/api/v1/me/avatar/", {"avatar": image_file("GIF", "x.gif")}, format="multipart")
    assert bad.status_code == 400 and "avatar" in bad.json()
    settings.AVATAR_MAX_MB = 0.001  # ~1 KB
    big = api.post("/api/v1/me/avatar/", {"avatar": image_file(size=(400, 400))}, format="multipart")
    assert big.status_code == 400 and "avatar" in big.json()
    settings.AVATAR_MAX_MB = 2
    me = api.post("/api/v1/me/avatar/", {"avatar": image_file()}, format="multipart").json()
    assert me["avatar"].startswith("/media/avatars/")
    assert api.get(me["avatar"]).status_code == 200
    assert api.delete("/api/v1/me/avatar/").json()["avatar"] is None


def test_config_endpoints(stages):
    pipeline = stages[0].pipeline
    api = session(make_user("cfg", "Configuradores"))
    field = api.post(
        "/api/v1/form-fields/", {"pipeline": pipeline.id, "label": "Plano", "type": "select", "options": []}, format="json"
    )
    assert field.status_code == 400 and "options" in field.json()
    field = api.post(
        "/api/v1/form-fields/",
        {"pipeline": pipeline.id, "label": "Plano", "type": "select", "options": ["100", "500"]},
        format="json",
    ).json()
    assert field["key"] == "plano" and field["options"] == ["100", "500"]
    assert FormField.objects.get().options == "100\n500"
    assert api.get(f"/api/v1/form-fields/?pipeline={pipeline.id}").json()["count"] == 1

    Deal.objects.create(title="X", stage=stages[0], form_data={"plano": "100"})
    assert api.delete(f"/api/v1/stages/{stages[0].id}/").status_code == 409
    assert api.delete(f"/api/v1/pipelines/{pipeline.id}/").status_code == 409
    assert api.delete(f"/api/v1/stages/{stages[1].id}/").status_code == 204
    assert api.patch(f"/api/v1/stages/{stages[2].id}/", {"allows_won": True}, format="json").json()["allows_won"] is True

    hook = api.post("/api/v1/webhooks/", {"url": "http://x.test/h", "events": ["deal.nope"]}, format="json")
    assert hook.status_code == 400 and "events" in hook.json()
    hook = api.post("/api/v1/webhooks/", {"url": "http://x.test/h", "events": ["deal.won"]}, format="json").json()
    assert len(hook["secret"]) >= 32
    endpoint = WebhookEndpoint.objects.get()
    delivery = WebhookDelivery.objects.create(endpoint=endpoint, event="deal.won", payload={}, body="{}")
    listed = api.get(f"/api/v1/webhook-deliveries/?endpoint={endpoint.id}").json()["results"]
    assert listed[0]["id"] == delivery.id and listed[0]["state"] == "falhou"
    assert api.post(f"/api/v1/webhook-deliveries/{delivery.id}/resend/").status_code == 200


def test_report_totals_and_filters(supervisor, stages):
    Deal.objects.create(title="A", stage=stages[0], value=100, recurring_value=10)
    won = Deal.objects.create(title="B", stage=stages[3], value=50)
    won.mark_won()
    data = session(supervisor).get("/api/v1/reports/deals/?status=open").json()
    assert data["count"] == 1 and data["totals"] == {"value": "100.00", "recurring_value": "10.00"}
    assert data["filters"]["status"] == "open" and data["results"][0]["title"] == "A"


def test_token_get_never_returns_the_key():
    developer_user = make_user("d3", "Desenvolvedores")
    developer = session(developer_user)
    assert developer.get("/api/v1/me/token/").json() == {"exists": False, "last4": None, "created": None}

    created = developer.post("/api/v1/me/token/")
    assert created.status_code == 201
    body = created.json()
    token = Token.objects.get(user=developer_user)
    assert body["key"] == token.key and body["last4"] == token.key[-4:] and body["created"]
    assert set(body) == {"key", "last4", "created"}

    status_body = developer.get("/api/v1/me/token/").json()
    assert status_body == {"exists": True, "last4": token.key[-4:], "created": body["created"]}
    assert token.key not in developer.get("/api/v1/me/token/").content.decode()

    # regenerar troca a chave (e o last4 acompanha); a anterior deixa de valer
    new_key = developer.post("/api/v1/me/token/").json()["key"]
    assert new_key != token.key and not Token.objects.filter(key=token.key).exists()
    assert developer.get("/api/v1/me/token/").json()["last4"] == new_key[-4:]
    assert developer.delete("/api/v1/me/token/").status_code == 204
    assert developer.get("/api/v1/me/token/").json()["exists"] is False



def test_deal_status_fields_are_read_only(user, stages):
    """status/fechamento só mudam por /win, /lose e /reopen (que geram atividade e webhook)."""
    api = session(user)
    deal = Deal.objects.create(title="RO", stage=stages[0], owner=user)
    resp = api.patch(f"/api/v1/deals/{deal.id}/", {"status": "won", "lost_reason": "x", "title": "RO2"}, format="json")
    assert resp.status_code == 200
    deal.refresh_from_db()
    assert deal.title == "RO2" and deal.status == "open" and deal.lost_reason == ""
