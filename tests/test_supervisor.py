"""Supervisor direto por usuário (Profile.supervisor) e filtro team no relatório."""

import pytest
from rest_framework.test import APIClient

from crm.models import Deal, Profile
from tests.conftest import make_user

pytestmark = pytest.mark.django_db


def session(user, lang="pt-BR"):
    client = APIClient(HTTP_ACCEPT_LANGUAGE=lang)
    client.force_login(user)
    return client


@pytest.fixture
def people(db):
    boss = make_user("chefe", "Supervisores")
    boss.first_name = "Chefe"
    boss.save()
    return {
        "boss": boss,
        "ana": make_user("ana", "Vendedores"),
        "bia": make_user("bia", "Vendedores"),
        "config": make_user("conf", "Configuradores"),
    }


def set_supervisor(client, user, supervisor):
    return client.patch(f"/api/v1/users/{user.id}/", {"supervisor": supervisor.id if supervisor else None}, format="json")


def test_only_configurator_sets_supervisor_and_it_shows_on_me_and_users(people):
    ana, boss = people["ana"], people["boss"]
    assert set_supervisor(session(boss), ana, boss).status_code == 403
    assert set_supervisor(session(ana), ana, boss).status_code == 403
    resp = set_supervisor(session(people["config"]), ana, boss)
    assert resp.status_code == 200
    assert resp.json()["supervisor"] == {"id": boss.id, "name": "Chefe"}
    assert session(ana).get("/api/v1/me/").json()["supervisor"] == {"id": boss.id, "name": "Chefe"}
    users = {u["username"]: u for u in session(ana).get("/api/v1/users/").json()["results"]}
    assert users["ana"]["supervisor"]["id"] == boss.id and users["bia"]["supervisor"] is None
    assert session(ana).get(f"/api/v1/users/{ana.id}/").json()["supervisor"]["id"] == boss.id
    # PUT não existe; só PATCH
    assert session(people["config"]).put(f"/api/v1/users/{ana.id}/", {"supervisor": None}, format="json").status_code == 405
    # null remove
    assert set_supervisor(session(people["config"]), ana, None).json()["supervisor"] is None


def test_supervisor_deleted_sets_null(people):
    Profile.objects.create(user=people["ana"], supervisor=people["bia"])
    people["bia"].delete()
    assert Profile.objects.get(user=people["ana"]).supervisor is None


@pytest.mark.parametrize(
    ("lang", "self_msg", "cycle_msg"),
    [
        ("pt-BR", "Um usuário não pode ser supervisor de si mesmo.", "Esse supervisor está abaixo deste usuário na equipe (ciclo)."),
        ("en", "A user cannot be their own supervisor.", "That supervisor is below this user in the team (cycle)."),
        ("es", "Un usuario no puede ser supervisor de sí mismo.", "Ese supervisor está por debajo de este usuario en el equipo (ciclo)."),
    ],
)
def test_self_and_cycles_are_rejected_translated(people, lang, self_msg, cycle_msg):
    client = session(people["config"], lang)
    ana, bia, boss = people["ana"], people["bia"], people["boss"]
    assert set_supervisor(client, ana, ana).json() == {"supervisor": [self_msg]}
    assert set_supervisor(client, ana, bia).status_code == 200
    assert set_supervisor(client, bia, boss).status_code == 200
    assert set_supervisor(client, boss, ana).json() == {"supervisor": [cycle_msg]}  # boss → ana → bia → boss
    assert set_supervisor(client, bia, ana).json() == {"supervisor": [cycle_msg]}


def test_team_filter_in_report_includes_supervisor_and_direct_reports(people, stages):
    ana, bia, boss = people["ana"], people["bia"], people["boss"]
    Profile.objects.create(user=ana, supervisor=boss)
    for title, owner in [("da ana", ana), ("da bia", bia), ("do chefe", boss), ("sem dono", None)]:
        Deal.objects.create(title=title, stage=stages[0], owner=owner)
    client = session(boss)
    titles = {d["title"] for d in client.get(f"/api/v1/reports/deals/?team={boss.id}").json()["results"]}
    assert titles == {"da ana", "do chefe"}
    assert len(client.get("/api/v1/reports/deals/").json()["results"]) == 4
    body = client.get(f"/api/v1/deals/export/?team={boss.id}").content.decode("utf-8-sig")
    assert "da ana" in body and "da bia" not in body


def test_report_permission_rule_is_unchanged(people):
    """Relatório continua exigindo o papel Supervisor; o supervisor de equipe não muda isso."""
    assert session(people["ana"]).get("/api/v1/reports/deals/").status_code == 403
