import pytest

from crm.models import Activity, Contact, Deal, FormField, Source, Tag

pytestmark = pytest.mark.django_db
HX = {"HTTP_HX_REQUEST": "true"}


def test_board_opens_deal_in_modal_without_changing_route(client, user, stages):
    client.force_login(user)
    deal = Deal.objects.create(title="Venda modal", stage=stages[0], owner=user)
    board = client.get("/funil/").content.decode()
    assert f'hx-get="/negocios/{deal.id}/"' in board and 'hx-target="#modal"' in board
    assert 'id="modal"' in board
    # os cards não podem herdar o hx-select/hx-swap do #board (senão o modal vem vazio)
    assert 'hx-disinherit="*"' in board

    frag = client.get(f"/negocios/{deal.id}/", **HX)
    html = frag.content.decode()
    assert frag.status_code == 200
    assert "modal-backdrop" in html and "Venda modal" in html
    assert "<html" not in html  # só o fragmento
    assert 'id="timeline"' in html and "Salvar alterações" in html
    assert f'<option value="{stages[1].id}">Contato</option>' in html  # etapa sem o nome do funil
    # link direto continua abrindo a página inteira
    full = client.get(f"/negocios/{deal.id}/").content.decode()
    assert "<html" in full and "Venda modal" in full


def test_edit_deal_in_modal(client, user, stages):
    client.force_login(user)
    contact = Contact.objects.create(name="Maria")
    source = Source.objects.create(name="Instagram")
    tag = Tag.objects.create(name="quente")
    FormField.objects.create(pipeline=stages[0].pipeline, label="Plano", type="select", options="A\nB")
    deal = Deal.objects.create(title="Venda", stage=stages[0], owner=user)
    data = {
        "title": "Venda editada",
        "contact": contact.id,
        "stage": stages[1].id,
        "source": source.id,
        "phone": "+55 11 97777-0000",
        "email": "maria@exemplo.com",
        "value": "",
        "recurring_value": "89.90",
        "tags": [tag.id],
    }
    resp = client.post(f"/negocios/{deal.id}/editar/", data, **HX)
    assert resp.status_code == 200
    assert "Plano" in resp.content.decode() and "error-box" in resp.content.decode()
    deal.refresh_from_db()
    assert deal.title == "Venda"  # formulário obrigatório bloqueou

    resp = client.post(f"/negocios/{deal.id}/editar/", {**data, "form_plano": "B"}, **HX)
    assert resp.status_code == 200 and resp["HX-Trigger"] == "dealsChanged"
    deal.refresh_from_db()
    assert deal.title == "Venda editada" and deal.stage == stages[1] and deal.source == source
    assert deal.phone == "+5511977770000" and str(deal.recurring_value) == "89.90" and deal.value == 0
    assert deal.form_data == {"plano": "B"} and list(deal.tags.all()) == [tag]
    assert Activity.objects.filter(deal=deal, kind="stage_change", author=user).exists()


def test_new_deal_in_modal(client, user, pipeline):
    client.force_login(user)
    frag = client.get(f"/negocios/novo/?pipeline={pipeline.id}", **HX).content.decode()
    assert "Novo negócio" in frag and "Criar negócio" in frag
    resp = client.post("/negocios/novo/", {"pipeline": pipeline.id, "title": "Lead novo", "stage": pipeline.stages.first().id}, **HX)
    assert resp.status_code == 200 and resp["HX-Trigger"] == "dealsChanged"
    deal = Deal.objects.get(title="Lead novo")
    assert deal.owner == user and deal.pipeline == pipeline


def test_win_and_lose_from_modal(client, user, stages):
    client.force_login(user)
    deal = Deal.objects.create(title="Venda", stage=stages[0], owner=user)
    html = client.get(f"/negocios/{deal.id}/", **HX).content.decode()
    assert "Ganhar" not in html and "Perder" not in html
    resp = client.post(f"/negocios/{deal.id}/ganhar/", **HX)
    assert "não permite marcar ganho" in resp.content.decode()
    deal.stage = stages[3]
    deal.save()
    html = client.get(f"/negocios/{deal.id}/", **HX).content.decode()
    assert "Ganhar" in html and "Perder" in html
    resp = client.post(f"/negocios/{deal.id}/perder/", {"reason": ""}, **HX)
    assert "Informe o motivo" in resp.content.decode()
    resp = client.post(f"/negocios/{deal.id}/ganhar/", **HX)
    assert resp["HX-Trigger"] == "dealsChanged" and "Reabrir" in resp.content.decode()
    deal.refresh_from_db()
    assert deal.status == "won"
