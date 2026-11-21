import pytest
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
    """Usuário do grupo Gestores (pode editar funis, etapas, tags e origens)."""
    user = get_user_model().objects.create_user("gestor", password="senha-de-teste-123")
    user.groups.add(Group.objects.get(name="Gestores"))
    return user


@pytest.fixture
def manager_api(manager):
    client = APIClient()
    client.force_authenticate(manager)
    return client


@pytest.fixture
def token(user):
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
