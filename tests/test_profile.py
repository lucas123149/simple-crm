import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from crm.models import Deal, Profile

pytestmark = pytest.mark.django_db
PASSWORD = "senha-de-teste-123"


@pytest.fixture(autouse=True)
def media(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path


def image_file(fmt="PNG", name="foto.png", size=(40, 40)):
    buf = io.BytesIO()
    Image.new("RGB", size, "red").save(buf, fmt)
    return SimpleUploadedFile(name, buf.getvalue(), content_type=f"image/{fmt.lower()}")


def test_profile_requires_login(client):
    assert client.get("/perfil/").status_code == 302


def test_update_name_and_avatar(client, user, stages):
    client.force_login(user)
    assert client.get("/perfil/").status_code == 200
    resp = client.post("/perfil/", {"action": "profile", "first_name": "Ana", "last_name": "Vendas", "avatar": image_file()})
    assert resp.status_code == 302
    user.refresh_from_db()
    assert user.get_full_name() == "Ana Vendas"
    avatar = Profile.objects.get(user=user).avatar
    assert avatar.name.startswith(f"avatars/{user.id}-") and avatar.name.endswith(".png")
    # foto aparece no topo e no card do responsável
    Deal.objects.create(title="Venda", stage=stages[0], owner=user)
    page = client.get("/funil/").content.decode()
    assert page.count(avatar.url) >= 2 and "Ana Vendas" in page
    # arquivo é servido via MEDIA
    assert client.get(avatar.url).status_code == 200
    # remover foto
    client.post("/perfil/", {"action": "profile", "first_name": "Ana", "last_name": "", "remove_avatar": "on"})
    assert not Profile.objects.get(user=user).avatar


def test_avatar_rejects_wrong_type_and_size(client, user, settings):
    client.force_login(user)
    fake = SimpleUploadedFile("foto.png", b"nao sou imagem", content_type="image/png")
    resp = client.post("/perfil/", {"action": "profile", "avatar": fake})
    assert resp.status_code == 200 and "avatar" in resp.context["profile_form"].errors
    gif = image_file("GIF", "foto.gif")
    resp = client.post("/perfil/", {"action": "profile", "avatar": gif})
    assert "avatar" in resp.context["profile_form"].errors
    settings.AVATAR_MAX_MB = 0.001  # ~1 KB
    big = image_file("PNG", "grande.png", size=(400, 400))
    resp = client.post("/perfil/", {"action": "profile", "avatar": big})
    assert "no máximo" in str(resp.context["profile_form"].errors["avatar"])
    assert not Profile.objects.get(user=user).avatar


def test_email_change_requires_current_password(client, user):
    client.force_login(user)
    resp = client.post("/perfil/", {"action": "email", "email": "novo@exemplo.com", "current_password": "errada"})
    assert resp.status_code == 200 and "Senha atual incorreta." in resp.content.decode()
    user.refresh_from_db()
    assert user.email == ""
    resp = client.post("/perfil/", {"action": "email", "email": "novo@exemplo.com", "current_password": PASSWORD})
    assert resp.status_code == 302
    user.refresh_from_db()
    assert user.email == "novo@exemplo.com"


def test_password_change_requires_current_and_keeps_session(client, user):
    client.force_login(user)
    new = "outra-senha-forte-456"
    resp = client.post("/perfil/", {"action": "password", "old_password": "errada", "new_password1": new, "new_password2": new})
    assert resp.status_code == 200 and "old_password" in resp.context["password_form"].errors
    resp = client.post("/perfil/", {"action": "password", "old_password": PASSWORD, "new_password1": "123", "new_password2": "123"})
    assert "new_password2" in resp.context["password_form"].errors  # validadores do Django
    resp = client.post("/perfil/", {"action": "password", "old_password": PASSWORD, "new_password1": new, "new_password2": new})
    assert resp.status_code == 302
    user.refresh_from_db()
    assert user.check_password(new)
    assert client.get("/funil/").status_code == 200  # continua logado (update_session_auth_hash)
