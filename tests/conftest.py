import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from crm.models import Pipeline, Stage


@pytest.fixture(autouse=True)
def sync_webhooks(settings):
    settings.WEBHOOKS_SYNC = True


@pytest.fixture
def user(db):
    return get_user_model().objects.create_user("vendedor", password="senha-de-teste-123")


@pytest.fixture
def manager(db):
    """Usuário do grupo Configuradores (edita funis, etapas, tags, origens, webhooks)."""
    user = get_user_model().objects.create_user("gestor", password="senha-de-teste-123")
    user.groups.add(Group.objects.get(name="Configuradores"))
    return user


def image_file(fmt="PNG", name="foto.png", size=(40, 40)):
    buf = io.BytesIO()
    Image.new("RGB", size, "red").save(buf, fmt)
    return SimpleUploadedFile(name, buf.getvalue(), content_type=f"image/{fmt.lower()}")


def make_user(username, *groups):
    user = get_user_model().objects.create_user(username, password="senha-de-teste-123")
    user.groups.add(*Group.objects.filter(name__in=groups))
    return user


@pytest.fixture
def supervisor(db):
    return make_user("supervisor", "Supervisores")


@pytest.fixture
def manager_api(manager):
    manager.groups.add(Group.objects.get(name="Desenvolvedores"))
    client = APIClient()
    client.force_authenticate(manager)
    return client


@pytest.fixture
def token(user):
    """Token de integração: o usuário precisa do papel Desenvolvedor para usar a API."""
    user.groups.add(Group.objects.get(name="Desenvolvedores"))
    return Token.objects.create(user=user)


@pytest.fixture
def api(token):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
    return client


@pytest.fixture
def pipeline(db):
    p = Pipeline.objects.create(name="Vendas")
    for i, name in enumerate(["Novo", "Contato", "Proposta", "Fechamento"]):
        Stage.objects.create(pipeline=p, name=name, order=i, allows_won=name == "Fechamento", allows_lost=name != "Novo")
    return p


@pytest.fixture
def stages(pipeline):
    return list(pipeline.stages.all())
