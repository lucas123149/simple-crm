import pytest

from crm.models import Deal, Pipeline, Source, Stage, Tag

pytestmark = pytest.mark.django_db

CONFIG_URLS = [
    "/config/",
    "/config/tags/",
    "/config/origens/",
]


def test_regular_user_gets_403_and_no_buttons(client, user, pipeline, stages):
    client.force_login(user)
    tag = Tag.objects.create(name="t")
    urls = CONFIG_URLS + [
        f"/config/funis/{pipeline.id}/",
        f"/config/etapas/{stages[0].id}/",
        f"/config/tags/{tag.id}/",
    ]
    for url in urls:
        assert client.get(url).status_code == 403, url
    assert client.post("/config/funis/novo/", {"name": "X"}).status_code == 403
    assert client.post(f"/config/etapas/{stages[0].id}/excluir/").status_code == 403
    assert client.post("/config/tags/", {"name": "nova", "color": "#000000"}).status_code == 403
    page = client.get("/funil/").content.decode()
    assert "Configurações" not in page and "Editar funil" not in page


def test_anonymous_is_redirected_to_login(client):
    resp = client.get("/config/")
    assert resp.status_code == 302 and "/contas/login/" in resp["Location"]


def test_manager_edits_pipeline_and_stages(client, manager, pipeline, stages):
    client.force_login(manager)
    page = client.get("/funil/").content.decode()
    assert "Configurações" in page and "Editar funil" in page
    assert client.get("/config/").status_code == 200

    resp = client.post("/config/funis/novo/", {"name": "Pós-venda"})
    new = Pipeline.objects.get(name="Pós-venda")
    assert resp["Location"] == f"/config/funis/{new.id}/"
    client.post(f"/config/funis/{new.id}/", {"add_stage": "1", "name": "Onboarding", "color": "#000000", "allows_lost": "on"})
    client.post(f"/config/funis/{new.id}/", {"add_stage": "1", "name": "Ativo", "color": "#111111", "allows_won": "on"})
    assert [(s.name, s.order, s.allows_won, s.allows_lost) for s in new.stages.all()] == [
        ("Onboarding", 0, False, True),
        ("Ativo", 1, True, False),
    ]
    client.post(f"/config/funis/{new.id}/", {"name": "Pós-venda 2"})
    new.refresh_from_db()
    assert new.name == "Pós-venda 2"

    ativo = new.stages.get(name="Ativo")
    client.post(f"/config/etapas/{ativo.id}/mover/", {"direction": "up"})
    assert list(new.stages.values_list("name", flat=True)) == ["Ativo", "Onboarding"]

    client.post(f"/config/etapas/{ativo.id}/", {"name": "Cliente ativo", "color": "#222222", "allows_won": "on", "allows_lost": "on"})
    ativo.refresh_from_db()
    assert ativo.name == "Cliente ativo" and ativo.allows_won and ativo.allows_lost

    # etapa com negócio não é excluída; vazia é
    Deal.objects.create(title="d", stage=ativo)
    client.post(f"/config/etapas/{ativo.id}/excluir/")
    assert Stage.objects.filter(pk=ativo.pk).exists()
    onboarding = new.stages.get(name="Onboarding")
    client.post(f"/config/etapas/{onboarding.id}/excluir/")
    assert not Stage.objects.filter(pk=onboarding.pk).exists()

    # funil com negócios não é excluído
    client.post(f"/config/funis/{new.id}/excluir/")
    assert Pipeline.objects.filter(pk=new.pk).exists()


def test_manager_crud_tags_and_sources(client, manager):
    client.force_login(manager)
    client.post("/config/tags/", {"name": "vip", "color": "#ff0000"})
    tag = Tag.objects.get(name="vip")
    client.post(f"/config/tags/{tag.id}/", {"name": "vip-ouro", "color": "#ffaa00"})
    tag.refresh_from_db()
    assert (tag.name, tag.color) == ("vip-ouro", "#ffaa00")
    client.post(f"/config/tags/{tag.id}/excluir/")
    assert not Tag.objects.exists()

    client.post("/config/origens/", {"name": "Instagram"})
    source = Source.objects.get(name="Instagram")
    assert "Instagram" in client.get("/config/origens/").content.decode()
    client.post(f"/config/origens/{source.id}/excluir/")
    assert not Source.objects.exists()
    assert client.get("/config/inexistente/").status_code == 404


def test_superuser_can_always_configure(client, django_user_model):
    admin = django_user_model.objects.create_superuser("root", password="senha-de-teste-123")
    client.force_login(admin)
    assert client.get("/config/").status_code == 200
