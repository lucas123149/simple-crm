import pytest

from crm.models import Activity, Deal

pytestmark = pytest.mark.django_db


def test_board_requires_login(client):
    resp = client.get("/funil/")
    assert resp.status_code == 302
    assert "/contas/login/" in resp["Location"]


def test_login_and_board(client, user, stages):
    Deal.objects.create(title="Negócio visível", stage=stages[0], owner=user)
    resp = client.post("/contas/login/", {"username": "vendedor", "password": "senha-de-teste-123"})
    assert resp.status_code == 302
    page = client.get("/funil/")
    assert page.status_code == 200
    assert "Negócio visível" in page.content.decode()


def test_board_move_and_note(client, user, stages):
    client.force_login(user)
    deal = Deal.objects.create(title="Venda", stage=stages[0], owner=user)
    assert client.post("/funil/mover/", {"deal": deal.id, "stage": stages[3].id}).status_code == 204
    deal.refresh_from_db()
    assert deal.stage == stages[3]
    resp = client.post(f"/negocios/{deal.id}/nota/", {"text": "anotação"}, HTTP_HX_REQUEST="true")
    assert resp.status_code == 200
    assert "anotação" in resp.content.decode()
    assert Activity.objects.filter(deal=deal, kind="note").exists()
    assert client.get(f"/negocios/{deal.id}/").status_code == 200
    assert client.get("/contatos/").status_code == 200
