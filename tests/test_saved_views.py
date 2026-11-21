"""Filtros salvos por usuário: /me/saved-views/."""

import pytest
from rest_framework.test import APIClient

from crm.models import SavedView
from tests.conftest import make_user

pytestmark = pytest.mark.django_db
URL = "/api/v1/me/saved-views/"


def session(user, lang="pt-BR"):
    client = APIClient(HTTP_ACCEPT_LANGUAGE=lang)
    client.force_login(user)
    return client


def test_crud_scoped_to_the_user(user):
    api = session(user)
    a = api.post(URL, {"name": "Quentes", "scope": "board", "query": "?tag=quente&pipeline=1", "position": 2},
                 format="json")
    assert a.status_code == 201
    assert a.json() == {"id": a.json()["id"], "name": "Quentes", "scope": "board", "query": "tag=quente&pipeline=1",
                        "position": 2}
    b = api.post(URL, {"name": "Ganhos do mês", "scope": "report", "query": "status=won"}, format="json").json()
    assert b["position"] == 0
    assert [v["name"] for v in api.get(URL).json()] == ["Quentes", "Ganhos do mês"]  # board, depois report
    assert [v["name"] for v in api.get(URL + "?scope=report").json()] == ["Ganhos do mês"]
    assert api.patch(f"{URL}{b['id']}/", {"name": "Ganhos", "position": 5}, format="json").json()["name"] == "Ganhos"
    assert api.put(f"{URL}{b['id']}/", {}, format="json").status_code == 405
    assert api.delete(f"{URL}{b['id']}/").status_code == 204

    other = session(make_user("outra", "Vendedores"))
    assert other.get(URL).json() == []
    assert other.patch(f"{URL}{a.json()['id']}/", {"name": "x"}, format="json").status_code == 404
    assert other.delete(f"{URL}{a.json()['id']}/").status_code == 404
    assert SavedView.objects.get().name == "Quentes"
    assert APIClient().get(URL).status_code in (401, 403)


@pytest.mark.parametrize("lang,msg", [("pt-BR", "\"grid\" não é um escolha válida."),
                                      ("en", "\"grid\" is not a valid choice."),
                                      ("es", "\"grid\" no es una elección válida.")])
def test_invalid_scope_translated(user, lang, msg):
    resp = session(user, lang).post(URL, {"name": "x", "scope": "grid"}, format="json")
    assert resp.status_code == 400 and resp.json()["scope"] == [msg]
