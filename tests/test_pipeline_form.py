import pytest

from crm.models import Deal, FormField

pytestmark = pytest.mark.django_db


@pytest.fixture
def form_fields(pipeline):
    FormField.objects.create(pipeline=pipeline, label="Plano", type="select", options="100 mega\n500 mega", order=0)
    FormField.objects.create(pipeline=pipeline, label="Data de instalação", type="date", order=1)
    FormField.objects.create(pipeline=pipeline, label="Pontos extras", type="number", required=False, order=2)
    FormField.objects.create(pipeline=pipeline, label="Tem fidelidade", type="bool", order=3)
    return list(pipeline.form_fields.all())


def test_keys_are_slugs_and_unique(pipeline, form_fields):
    assert [f.key for f in form_fields] == ["plano", "data_de_instalacao", "pontos_extras", "tem_fidelidade"]
    dup = FormField.objects.create(pipeline=pipeline, label="Plano")
    assert dup.key == "plano_2"


def test_api_requires_form_fields(api, stages, form_fields):
    resp = api.post("/api/v1/deals/", {"title": "Venda", "stage": stages[0].id}, format="json")
    assert resp.status_code == 400
    errors = resp.json()["form_data"]
    assert set(errors) == {"plano", "data_de_instalacao", "tem_fidelidade"}

    bad = api.post(
        "/api/v1/deals/",
        {"title": "Venda", "stage": stages[0].id, "form_data": {"plano": "1 giga", "data_de_instalacao": "31/02", "tem_fidelidade": True}},
        format="json",
    )
    assert set(bad.json()["form_data"]) == {"plano", "data_de_instalacao"}

    ok = api.post(
        "/api/v1/deals/",
        {
            "title": "Venda",
            "stage": stages[0].id,
            "form_data": {"plano": "500 mega", "data_de_instalacao": "2026-12-01", "pontos_extras": 2, "tem_fidelidade": False},
        },
        format="json",
    )
    assert ok.status_code == 201, ok.content
    assert ok.json()["form_data"] == {
        "plano": "500 mega", "data_de_instalacao": "2026-12-01", "pontos_extras": "2", "tem_fidelidade": False,
    }
    deal_id = ok.json()["id"]
    # PATCH parcial mescla com as respostas existentes
    resp = api.patch(f"/api/v1/deals/{deal_id}/", {"form_data": {"plano": "100 mega"}}, format="json")
    assert resp.status_code == 200 and resp.json()["form_data"]["data_de_instalacao"] == "2026-12-01"
    assert api.patch(f"/api/v1/deals/{deal_id}/", {"form_data": {"plano": ""}}, format="json").status_code == 400

    schema = api.get(f"/api/v1/pipelines/{stages[0].pipeline_id}/").json()["form_fields"]
    expected = {"key": "plano", "label": "Plano", "type": "select", "options": ["100 mega", "500 mega"], "required": True}
    assert expected.items() <= schema[0].items()


def test_move_blocked_until_form_filled(api, client, user, stages, form_fields):
    deal = Deal.objects.create(title="Antigo", stage=stages[0], owner=user)  # criado antes do formulário existir
    resp = api.post(f"/api/v1/deals/{deal.id}/move/", {"stage": stages[1].id}, format="json")
    assert resp.status_code == 400 and "Plano" in resp.json()["detail"]
    client.force_login(user)
    resp = client.post("/funil/mover/", {"deal": deal.id, "stage": stages[1].id})
    assert resp.status_code == 400 and "Preencha o formulário do funil" in resp.content.decode()

    deal.form_data = {"plano": "100 mega", "data_de_instalacao": "2026-12-01", "tem_fidelidade": True}
    deal.save()
    assert client.post("/funil/mover/", {"deal": deal.id, "stage": stages[3].id}).status_code == 204
    deal.refresh_from_db()
    deal.mark_won()


def test_manager_builds_form_in_ui(client, manager, pipeline):
    client.force_login(manager)
    url = f"/config/funis/{pipeline.id}/"
    client.post(url, {"add_field": "1", "label": "Plano", "type": "select", "options": "", "required": "on"})
    assert not pipeline.form_fields.exists()  # seleção sem opções é rejeitada
    client.post(url, {"add_field": "1", "label": "Plano", "type": "select", "options": "A\nB", "required": "on"})
    client.post(url, {"add_field": "1", "label": "CPF", "type": "text", "options": ""})
    assert [(f.label, f.required, f.order) for f in pipeline.form_fields.all()] == [("Plano", True, 0), ("CPF", False, 1)]
    cpf = pipeline.form_fields.get(key="cpf")
    client.post(f"/config/campos/{cpf.id}/mover/", {"direction": "up"})
    assert list(pipeline.form_fields.values_list("key", flat=True)) == ["cpf", "plano"]
    client.post(f"/config/campos/{cpf.id}/", {"label": "CPF/CNPJ", "type": "text", "options": "", "required": "on"})
    cpf.refresh_from_db()
    assert cpf.label == "CPF/CNPJ" and cpf.key == "cpf" and cpf.required
    client.post(f"/config/campos/{cpf.id}/excluir/")
    assert list(pipeline.form_fields.values_list("key", flat=True)) == ["plano"]


def test_regular_user_cannot_edit_form(client, user, pipeline, form_fields):
    client.force_login(user)
    assert client.get(f"/config/campos/{form_fields[0].id}/").status_code == 403
    assert client.post(f"/config/campos/{form_fields[0].id}/excluir/").status_code == 403
