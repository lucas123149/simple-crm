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


def test_move_blocked_until_form_filled(api, user, stages, form_fields):
    deal = Deal.objects.create(title="Antigo", stage=stages[0], owner=user)  # criado antes do formulário existir
    resp = api.post(f"/api/v1/deals/{deal.id}/move/", {"stage": stages[1].id}, format="json")
    assert resp.status_code == 400 and "Preencha o formulário do funil" in resp.json()["detail"]
    assert "Plano" in resp.json()["detail"]

    deal.form_data = {"plano": "100 mega", "data_de_instalacao": "2026-12-01", "tem_fidelidade": True}
    deal.save()
    assert api.post(f"/api/v1/deals/{deal.id}/move/", {"stage": stages[3].id}, format="json").status_code == 200
    deal.refresh_from_db()
    deal.mark_won()
