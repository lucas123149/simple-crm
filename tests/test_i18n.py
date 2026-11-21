"""Mensagens da API traduzidas pelo Accept-Language (pt-BR, en, es; fallback pt-BR)."""

import pytest
from rest_framework.test import APIClient

from crm.models import Deal, FormField
from tests.conftest import make_user
from tests.test_profile import image_file

pytestmark = pytest.mark.django_db
PASSWORD = "senha-de-teste-123"
LANGS = ["pt-BR", "en", "es"]


@pytest.fixture(autouse=True)
def media(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path


def client_for(user, lang):
    client = APIClient(HTTP_ACCEPT_LANGUAGE=lang)
    client.force_login(user)
    return client


EXPECTED = {
    "required": {"pt-BR": "Este campo é obrigatório.", "en": "This field is required.", "es": "Este campo es requerido."},
    "password": {"pt-BR": "Senha atual incorreta.", "en": "Current password is incorrect.", "es": "La contraseña actual es incorrecta."},
    "role": {
        "pt-BR": "Seu usuário não tem o papel necessário para esta operação.",
        "en": "Your user does not have the role required for this operation.",
        "es": "Su usuario no tiene el rol necesario para esta operación.",
    },
    "csrf": {
        "pt-BR": "Falha na verificação CSRF. Recarregue a página e tente de novo.",
        "en": "CSRF verification failed. Reload the page and try again.",
        "es": "Falló la verificación CSRF. Recargue la página e inténtelo de nuevo.",
    },
    "won": {
        "pt-BR": 'A etapa "Novo" não permite marcar ganho.',
        "en": 'The stage "Novo" does not allow marking the deal as won.',
        "es": 'La etapa "Novo" no permite marcar el negocio como ganado.',
    },
    "lost": {
        "pt-BR": 'A etapa "Novo" não permite marcar perda.',
        "en": 'The stage "Novo" does not allow marking the deal as lost.',
        "es": 'La etapa "Novo" no permite marcar el negocio como perdido.',
    },
    "stage409": {
        "pt-BR": 'A etapa "Novo" tem 1 negócio(s); mova-os antes de excluir.',
        "en": 'The stage "Novo" has 1 deal(s); move them before deleting.',
        "es": 'La etapa "Novo" tiene 1 negocio(s); muévalos antes de eliminarla.',
    },
    "pipeline409": {
        "pt-BR": "O funil tem negócios; mova ou exclua os negócios antes.",
        "en": "The pipeline has deals; move or delete them first.",
        "es": "El embudo tiene negocios; muévalos o elimínelos antes.",
    },
    "phone": {
        "pt-BR": "Use o formato E.164, ex.: +5511999990000.",
        "en": "Use the E.164 format, e.g. +5511999990000.",
        "es": "Use el formato E.164, p. ej.: +5511999990000.",
    },
    "email": {
        "pt-BR": "Insira um endereço de email válido.",
        "en": "Enter a valid email address.",
        "es": "Introduzca una dirección de correo electrónico válida.",
    },
    "avatar": {
        "pt-BR": "Use uma imagem JPEG, PNG ou WebP.",
        "en": "Use a JPEG, PNG or WebP image.",
        "es": "Use una imagen JPEG, PNG o WebP.",
    },
    "move": {
        "pt-BR": "Preencha o formulário do funil. Cidade: Este campo é obrigatório.",
        "en": "Fill in the pipeline form. Cidade: This field is required.",
        "es": "Complete el formulario del embudo. Cidade: Este campo es requerido.",
    },
    "login": {"pt-BR": "Usuário ou senha inválidos.", "en": "Invalid username or password.", "es": "Usuario o contraseña no válidos."},
    "anon": {
        "pt-BR": "As credenciais de autenticação não foram fornecidas.",
        "en": "Authentication credentials were not provided.",
        "es": "Las credenciales de autenticación no se proveyeron.",
    },
}


@pytest.mark.parametrize("lang", LANGS)
def test_messages_follow_accept_language(lang, user, stages):
    t = {k: v[lang] for k, v in EXPECTED.items()}
    pipeline = stages[0].pipeline
    FormField.objects.create(pipeline=pipeline, label="Cidade", required=True)
    api = client_for(user, lang)

    resp = api.post("/api/v1/deals/", {"title": "X", "stage": stages[0].id}, format="json")
    assert resp.status_code == 400 and resp.json() == {"form_data": {"cidade": [t["required"]]}}

    resp = api.post("/api/v1/deals/", {"title": "X", "stage": stages[0].id, "phone": "123", "email": "x"}, format="json")
    assert resp.json()["phone"] == [t["phone"]] and resp.json()["email"] == [t["email"]]

    deal = Deal.objects.create(title="Sem formulário", stage=stages[0], owner=user)
    resp = api.post(f"/api/v1/deals/{deal.id}/move/", {"stage": stages[1].id}, format="json")
    assert resp.status_code == 400 and resp.json() == {"detail": t["move"]}
    assert api.post(f"/api/v1/deals/{deal.id}/win/").json() == {"detail": t["won"]}
    pipeline.stages.filter(pk=stages[0].pk).update(allows_lost=False)
    assert api.post(f"/api/v1/deals/{deal.id}/lose/", {"reason": "x"}, format="json").json() == {"detail": t["lost"]}

    resp = api.post("/api/v1/me/email/", {"email": "a@b.com", "current_password": "x"}, format="json")
    assert resp.json() == {"current_password": [t["password"]]}
    resp = api.post("/api/v1/me/avatar/", {"avatar": image_file("BMP", "x.png")}, format="multipart")
    assert resp.status_code == 400 and t["avatar"] in resp.json()["avatar"]

    assert api.post("/api/v1/tags/", {"name": "t"}, format="json").json() == {"detail": t["role"]}

    config = client_for(make_user(f"cfg-{lang}", "Configuradores"), lang)
    resp = config.delete(f"/api/v1/stages/{stages[0].id}/")
    assert resp.status_code == 409 and resp.json() == {"detail": t["stage409"]}
    assert config.delete(f"/api/v1/pipelines/{pipeline.id}/").json() == {"detail": t["pipeline409"]}

    strict = APIClient(enforce_csrf_checks=True, HTTP_ACCEPT_LANGUAGE=lang)
    assert strict.post("/api/v1/auth/login/", {"username": "x", "password": "y"}, format="json").json() == {"detail": t["csrf"]}
    strict.force_login(user)
    assert strict.patch("/api/v1/me/", {"first_name": "A"}, format="json").json() == {"detail": t["csrf"]}

    anon = APIClient(HTTP_ACCEPT_LANGUAGE=lang)
    assert anon.get("/api/v1/me/").json() == {"detail": t["anon"]}
    assert anon.post("/api/v1/auth/login/", {"username": "x", "password": "y"}, format="json").json() == {"detail": t["login"]}


@pytest.mark.parametrize("header", ["fr-FR,fr;q=0.9", "", "de"])
def test_unknown_language_falls_back_to_pt_br(header, user):
    api = client_for(user, header)
    resp = api.post("/api/v1/me/email/", {"email": "a@b.com", "current_password": "x"}, format="json")
    assert resp.json() == {"current_password": ["Senha atual incorreta."]}


def test_regional_variants(user):
    assert client_for(user, "en-US,en;q=0.9").post("/api/v1/me/email/", {"email": "a@b.com", "current_password": "x"},
                                                   format="json").json()["current_password"] == [EXPECTED["password"]["en"]]
    assert client_for(user, "es-AR").post("/api/v1/me/email/", {"email": "a@b.com", "current_password": "x"},
                                          format="json").json()["current_password"] == [EXPECTED["password"]["es"]]
