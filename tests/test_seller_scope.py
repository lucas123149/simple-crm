"""Vendedor puro só enxerga e trabalha os negócios em que é o responsável.

Supervisor, Configurador e Desenvolvedor (e superusuário) veem todos.
"""

import pytest
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from crm.models import Activity, Contact, Deal
from tests.conftest import make_user

pytestmark = pytest.mark.django_db


def session(user, lang="pt-BR"):
    client = APIClient(HTTP_ACCEPT_LANGUAGE=lang)
    client.force_login(user)
    return client


@pytest.fixture
def ana(db):
    return make_user("ana", "Vendedores")


@pytest.fixture
def beto(db):
    return make_user("beto", "Vendedores")


@pytest.fixture
def deals(ana, beto, stages):
    contact = Contact.objects.create(name="Cliente", phone="+5511900000001")
    mine = Deal.objects.create(title="Da Ana", stage=stages[0], owner=ana, contact=contact)
    theirs = Deal.objects.create(title="Do Beto", stage=stages[3], owner=beto, contact=contact)
    orphan = Deal.objects.create(title="Sem dono", stage=stages[0])
    Activity.objects.create(deal=theirs, contact=contact, kind=Activity.Kind.NOTE, text="segredo do Beto")
    return mine, theirs, orphan


def titles(resp):
    return sorted(d["title"] for d in resp.json()["results"])


def test_list_shows_only_own_deals_even_with_owner_param(ana, beto, deals):
    api = session(ana)
    assert titles(api.get("/api/v1/deals/")) == ["Da Ana"]
    # /deals/ não tem filtro owner: o parâmetro é ignorado e nada de outro vaza
    assert titles(api.get(f"/api/v1/deals/?owner={beto.id}")) == ["Da Ana"]
    assert titles(api.get(f"/api/v1/deals/?contact={deals[1].contact_id}")) == ["Da Ana"]


def test_other_sellers_deal_is_404_everywhere(ana, stages, deals):
    api = session(ana)
    other = deals[1].id
    assert api.get(f"/api/v1/deals/{other}/").status_code == 404
    assert api.patch(f"/api/v1/deals/{other}/", {"title": "x", "tags": ["vip"]}, format="json").status_code == 404
    assert api.delete(f"/api/v1/deals/{other}/").status_code == 404
    assert api.post(f"/api/v1/deals/{other}/move/", {"stage": stages[1].id}, format="json").status_code == 404
    assert api.post(f"/api/v1/deals/{other}/win/").status_code == 404
    assert api.post(f"/api/v1/deals/{other}/lose/", {"reason": "preço"}, format="json").status_code == 404
    assert api.post(f"/api/v1/deals/{other}/reopen/").status_code == 404
    assert api.get(f"/api/v1/deals/{other}/notes/").status_code == 404
    assert api.post(f"/api/v1/deals/{other}/notes/", {"text": "x"}, format="json").status_code == 404
    assert Deal.objects.get(pk=other).title == "Do Beto"
    # linha do tempo: atividades de negócio de outro somem; criar nele é "objeto não existe"
    texts = [a["text"] for a in api.get("/api/v1/activities/").json()["results"]]
    assert "segredo do Beto" not in texts
    assert api.get(f"/api/v1/activities/?deal={other}").json()["results"] == []
    resp = api.post("/api/v1/activities/", {"deal": other, "kind": "note", "text": "x"}, format="json")
    assert resp.status_code == 400 and "deal" in resp.json()


def test_seller_still_works_own_deal(ana, stages, deals):
    api = session(ana)
    mine = deals[0].id
    assert api.patch(f"/api/v1/deals/{mine}/", {"title": "Da Ana 2"}, format="json").status_code == 200
    assert api.post(f"/api/v1/deals/{mine}/move/", {"stage": stages[3].id}, format="json").status_code == 200
    assert api.post(f"/api/v1/deals/{mine}/win/").json()["status"] == "won"
    assert api.post(f"/api/v1/deals/{mine}/notes/", {"text": "ok"}, format="json").status_code == 201


@pytest.mark.parametrize("lang,msg", [("pt-BR", "Você só pode atribuir negócios a si mesmo."),
                                      ("en", "You can only assign deals to yourself."),
                                      ("es", "Solo puedes asignarte negocios a ti mismo.")])
def test_seller_creates_as_owner_and_cannot_assign_others(ana, beto, stages, deals, lang, msg):
    api = session(ana, lang)
    created = api.post("/api/v1/deals/", {"title": "Novo", "stage": stages[0].id}, format="json")
    assert created.status_code == 201 and created.json()["owner"] == ana.id
    explicit_none = api.post("/api/v1/deals/", {"title": "N2", "stage": stages[0].id, "owner": None}, format="json")
    assert explicit_none.json()["owner"] == ana.id
    resp = api.post("/api/v1/deals/", {"title": "N3", "stage": stages[0].id, "owner": beto.id}, format="json")
    assert resp.status_code == 400 and resp.json() == {"owner": [msg]}
    mine = deals[0].id
    for owner in (beto.id, None):
        resp = api.patch(f"/api/v1/deals/{mine}/", {"owner": owner}, format="json")
        assert resp.status_code == 400 and resp.json() == {"owner": [msg]}
    assert api.patch(f"/api/v1/deals/{mine}/", {"owner": ana.id}, format="json").status_code == 200
    assert not Deal.objects.filter(title="N3").exists()


def test_supervisor_configurator_and_developer_assign_owner(ana, beto, supervisor, manager, stages, deals):
    dev = make_user("dev", "Desenvolvedores")
    for user in (supervisor, manager, dev):
        resp = session(user).post("/api/v1/deals/", {"title": f"P/ Beto {user}", "stage": stages[0].id, "owner": beto.id},
                                  format="json")
        assert resp.status_code == 201 and resp.json()["owner"] == beto.id
    resp = session(supervisor).patch(f"/api/v1/deals/{deals[0].id}/", {"owner": beto.id}, format="json")
    assert resp.status_code == 200
    assert session(ana).get(f"/api/v1/deals/{deals[0].id}/").status_code == 404  # transferido: sumiu para a Ana


@pytest.mark.parametrize("groups", [["Supervisores"], ["Configuradores"], ["Desenvolvedores"],
                                    ["Vendedores", "Supervisores", "Configuradores"]])
def test_supervisor_configurator_developer_and_multi_role_see_everything(ana, stages, deals, groups):
    api = session(make_user("ve-tudo", *groups))
    assert titles(api.get("/api/v1/deals/")) == ["Da Ana", "Do Beto", "Sem dono"]
    assert titles(api.get(f"/api/v1/deals/?owner={ana.id}")) == ["Da Ana", "Do Beto", "Sem dono"]  # sem filtro owner
    other = deals[1].id
    assert api.get(f"/api/v1/deals/{other}/").status_code == 200
    assert api.patch(f"/api/v1/deals/{other}/", {"title": "Do Beto 2"}, format="json").status_code == 200
    assert api.post(f"/api/v1/deals/{other}/move/", {"stage": stages[2].id}, format="json").status_code == 200
    assert api.post(f"/api/v1/deals/{other}/lose/", {"reason": "preço"}, format="json").json()["status"] == "lost"
    assert api.post(f"/api/v1/deals/{other}/reopen/").json()["status"] == "open"
    assert api.post(f"/api/v1/deals/{other}/notes/", {"text": "ok"}, format="json").status_code == 201
    texts = [a["text"] for a in api.get(f"/api/v1/activities/?deal={other}").json()["results"]]
    assert "segredo do Beto" in texts


def test_developer_token_integration_sees_everything(stages, deals):
    dev = make_user("integracao", "Desenvolvedores")
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.create(user=dev).key}")
    assert titles(api.get("/api/v1/deals/")) == ["Da Ana", "Do Beto", "Sem dono"]
    assert api.get(f"/api/v1/deals/{deals[1].id}/").status_code == 200


@pytest.mark.parametrize("group", ["Supervisores", "Configuradores", "Desenvolvedores"])
def test_roles_that_see_everything_on_django_pages(client, stages, deals, group):
    client.force_login(make_user("ve-tudo", group))
    board = client.get(f"/funil/?pipeline={stages[0].pipeline_id}").content.decode()
    assert "Da Ana" in board and "Do Beto" in board and "Sem dono" in board
    other = deals[1].id
    assert client.get(f"/negocios/{other}/").status_code == 200
    assert client.post(f"/negocios/{other}/nota/", {"text": "x"}).status_code == 302
    assert client.post("/funil/mover/", {"deal": other, "stage": stages[2].id}).status_code == 204
    contact_page = client.get(f"/contatos/{deals[0].contact_id}/").content.decode()
    assert "Do Beto" in contact_page and "segredo do Beto" in contact_page
    timeline = client.post(f"/contatos/{deals[0].contact_id}/nota/", {"text": "y"}, HTTP_HX_REQUEST="true")
    assert timeline.status_code == 200 and "segredo do Beto" in timeline.content.decode()


@pytest.mark.parametrize("groups", [["Vendedores"], ["Configuradores"], ["Desenvolvedores"]])
def test_reports_dashboard_and_export_unchanged(supervisor, deals, groups):
    seller = session(make_user("sem-supervisor", *groups))
    for url in ("/api/v1/reports/deals/", "/api/v1/dashboard/", "/api/v1/deals/export/", f"/api/v1/deals/export/?ids={deals[1].id}"):
        assert seller.get(url).status_code == 403, url
    sup = session(supervisor)
    assert sup.get("/api/v1/reports/deals/").json()["count"] == 3
    assert sup.get("/api/v1/dashboard/").status_code == 200
    csv = sup.get("/api/v1/deals/export/").content.decode()
    assert "Da Ana" in csv and "Do Beto" in csv


def test_server_rendered_pages_follow_the_same_scope(client, ana, stages, deals):
    client.force_login(ana)
    board = client.get(f"/funil/?pipeline={stages[0].pipeline_id}").content.decode()
    assert "Da Ana" in board and "Do Beto" not in board and "Sem dono" not in board
    other = deals[1].id
    assert client.get(f"/negocios/{other}/").status_code == 404
    assert client.post("/funil/mover/", {"deal": other, "stage": stages[1].id}).status_code == 404
    assert client.post(f"/negocios/{other}/ganhar/").status_code == 404
    assert client.post(f"/negocios/{other}/nota/", {"text": "x"}).status_code == 404
    contact_page = client.get(f"/contatos/{deals[0].contact_id}/").content.decode()
    assert "Da Ana" in contact_page and "Do Beto" not in contact_page and "segredo do Beto" not in contact_page
    # o select de responsável fica travado no próprio vendedor
    resp = client.post("/negocios/novo/", {"pipeline": stages[0].pipeline_id, "title": "Pela tela", "stage": stages[0].id,
                                           "owner": deals[1].owner_id})
    assert resp.status_code == 302 and Deal.objects.get(title="Pela tela").owner == ana
