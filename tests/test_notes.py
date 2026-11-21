"""Anotações por negócio: /deals/{id}/notes/ (reaproveita Activity kind=note)."""

import pytest
from rest_framework.test import APIClient

from crm.models import Activity, Deal
from tests.conftest import make_user

pytestmark = pytest.mark.django_db


def session(user, lang="pt-BR"):
    client = APIClient(HTTP_ACCEPT_LANGUAGE=lang)
    client.force_login(user)
    return client


@pytest.fixture
def deal(user, stages):
    return Deal.objects.create(title="Plano", stage=stages[0], owner=user)


def test_create_list_and_timeline(user, deal):
    user.first_name = "Vera"
    user.save()
    api = session(user)
    resp = api.post(f"/api/v1/deals/{deal.id}/notes/", {"text": "  Ligar amanhã  "}, format="json")
    assert resp.status_code == 201
    note = resp.json()
    assert note["text"] == "Ligar amanhã" and note["author"] == {"id": user.id, "name": "Vera", "avatar": None}
    assert set(note) == {"id", "text", "author", "created_at"}
    api.post(f"/api/v1/deals/{deal.id}/notes/", {"text": "Segunda"}, format="json")
    Activity.objects.create(deal=deal, kind=Activity.Kind.STAGE_CHANGE, text="A → B")  # não é nota
    notes = api.get(f"/api/v1/deals/{deal.id}/notes/").json()
    assert [n["text"] for n in notes] == ["Segunda", "Ligar amanhã"]
    # a mesma nota aparece na linha do tempo de /activities/
    kinds = [a["kind"] for a in api.get(f"/api/v1/activities/?deal={deal.id}").json()["results"]]
    assert kinds.count("note") == 2
    assert api.post(f"/api/v1/deals/{deal.id}/notes/", {"text": "   "}, format="json").status_code == 400


def test_permissions(user, supervisor, deal):
    nobody = make_user("sem-papel")
    nobody.groups.clear()
    own = Deal.objects.create(title="Do leitor", stage=deal.stage, owner=nobody)
    viewer = session(nobody)
    assert viewer.get(f"/api/v1/deals/{own.id}/notes/").status_code == 200
    assert viewer.post(f"/api/v1/deals/{own.id}/notes/", {"text": "x"}, format="json").status_code == 403
    # negócio de outro responsável: some para quem não é Supervisor
    assert viewer.get(f"/api/v1/deals/{deal.id}/notes/").status_code == 404
    other = session(make_user("outro", "Vendedores"))
    assert other.get(f"/api/v1/deals/{deal.id}/notes/").status_code == 404
    assert other.post(f"/api/v1/deals/{deal.id}/notes/", {"text": "x"}, format="json").status_code == 404
    assert APIClient().get(f"/api/v1/deals/{deal.id}/notes/").status_code in (401, 403)


@pytest.mark.parametrize("lang,msg", [("pt-BR", "Só o autor ou um supervisor pode apagar esta anotação."),
                                      ("en", "Only the author or a supervisor can delete this note."),
                                      ("es", "Solo el autor o un supervisor puede borrar esta nota.")])
def test_delete_only_author_or_supervisor(user, supervisor, deal, lang, msg):
    author = session(user)  # vendedor responsável pelo negócio
    sup = session(supervisor)
    n1 = author.post(f"/api/v1/deals/{deal.id}/notes/", {"text": "1"}, format="json").json()["id"]
    n2 = author.post(f"/api/v1/deals/{deal.id}/notes/", {"text": "2"}, format="json").json()["id"]
    n3 = sup.post(f"/api/v1/deals/{deal.id}/notes/", {"text": "3"}, format="json").json()["id"]
    resp = session(user, lang).delete(f"/api/v1/deals/{deal.id}/notes/{n3}/")  # nota do supervisor
    assert resp.status_code == 403 and resp.json() == {"detail": msg}
    other = session(make_user("outro", "Vendedores"))  # não vê o negócio: 404
    assert other.delete(f"/api/v1/deals/{deal.id}/notes/{n1}/").status_code == 404
    assert author.delete(f"/api/v1/deals/{deal.id}/notes/{n1}/").status_code == 204
    assert sup.delete(f"/api/v1/deals/{deal.id}/notes/{n2}/").status_code == 204
    assert author.delete(f"/api/v1/deals/{deal.id}/notes/{n2}/").status_code == 404
    # não apaga atividades que não são nota, nem nota de outro negócio
    change = Activity.objects.create(deal=deal, kind=Activity.Kind.STAGE_CHANGE, text="A → B", author=user)
    assert author.delete(f"/api/v1/deals/{deal.id}/notes/{change.id}/").status_code == 404
