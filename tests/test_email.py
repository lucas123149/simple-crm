"""Conexão de e-mail: configuração no banco (senha cifrada e só de escrita), fallback para
o .env e para o console, envio de teste e erros SMTP traduzidos."""

import smtplib
import socket

import pytest
from django.core import mail
from django.urls import reverse
from rest_framework.test import APIClient

from crm import mailer
from crm.models import EmailSettings
from tests.conftest import make_user

pytestmark = pytest.mark.django_db
SECRET = "segredo-smtp-XYZ-123"
URL = "/api/v1/settings/email/"
TEST_URL = "/api/v1/settings/email/test/"
CONFIG = {
    "enabled": True, "backend": "smtp", "host": "smtp.exemplo.test", "port": 2525, "username": "crm",
    "password": SECRET, "security": "none", "from_email": "crm@exemplo.test", "from_name": "Simple CRM",
}


@pytest.fixture
def smtp_is_locmem(monkeypatch):
    """O backend SMTP da config do banco vira locmem: o envio cai em mail.outbox."""
    monkeypatch.setitem(mailer.BACKENDS, "smtp", "django.core.mail.backends.locmem.EmailBackend")


def client_for(user, lang="pt-BR"):
    client = APIClient(HTTP_ACCEPT_LANGUAGE=lang)
    client.force_login(user)
    return client


@pytest.fixture
def config_api(manager):
    return client_for(manager)


def test_only_configurators_reach_the_email_settings(user, supervisor):
    for who in (user, supervisor):
        client = client_for(who)
        assert client.get(URL).status_code == 403
        assert client.put(URL, CONFIG, format="json").status_code == 403
        assert client.post(TEST_URL, {"to": "a@b.test"}, format="json").status_code == 403
    assert APIClient().get(URL).status_code == 401


def test_token_of_a_plain_configurator_is_refused(manager):
    from rest_framework.authtoken.models import Token

    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.create(user=manager).key}")
    assert client.get(URL).status_code == 403


def test_get_defaults_without_password(config_api):
    body = config_api.get(URL).json()
    assert body["enabled"] is False
    assert body["has_password"] is False
    assert body["active_source"] == "console"
    assert "password" not in body and "password_encrypted" not in body


def test_password_is_write_only_and_encrypted(config_api):
    response = config_api.put(URL, CONFIG, format="json")
    assert response.status_code == 200, response.content
    assert SECRET not in response.content.decode()
    body = response.json()
    assert body["has_password"] is True and body["active_source"] == "database"
    assert "password" not in body

    stored = EmailSettings.objects.get()
    assert stored.password_encrypted and SECRET not in stored.password_encrypted
    assert stored.get_password() == SECRET
    assert SECRET not in config_api.get(URL).content.decode()


def test_omitted_password_is_kept_and_empty_clears(config_api):
    config_api.put(URL, CONFIG, format="json")
    config_api.patch(URL, {"host": "outro.test"}, format="json")
    config_api.put(URL, {**CONFIG, "password": None}, format="json")
    assert EmailSettings.load().get_password() == SECRET
    body = config_api.patch(URL, {"password": ""}, format="json").json()
    assert body["has_password"] is False


def test_encryption_key_from_env_wins(settings):
    settings.EMAIL_ENCRYPTION_KEY = "chave-1"
    obj = EmailSettings.load()
    obj.set_password(SECRET)
    obj.save()
    assert EmailSettings.load().get_password() == SECRET
    settings.EMAIL_ENCRYPTION_KEY = "chave-2"
    assert EmailSettings.load().get_password() == ""  # chave errada não decifra (nem quebra)


@pytest.mark.parametrize(
    ("lang", "message"),
    [("pt-BR", "Informe o servidor SMTP"), ("en", "Enter the SMTP server"), ("es", "Introduce el servidor SMTP")],
)
def test_enabling_requires_host_and_sender(manager, lang, message):
    response = client_for(manager, lang).put(URL, {**CONFIG, "host": "", "from_email": ""}, format="json")
    assert response.status_code == 400
    assert message in response.json()["host"][0]
    assert "from_email" in response.json()


def test_invalid_port(config_api):
    response = config_api.put(URL, {**CONFIG, "port": 70000}, format="json")
    assert response.status_code == 400 and "port" in response.json()


def test_test_email_uses_the_database_config(config_api, smtp_is_locmem):
    config_api.put(URL, CONFIG, format="json")
    response = config_api.post(TEST_URL, {"to": "destino@exemplo.test"}, format="json")
    assert response.json() == {"ok": True, "source": "database", "to": "destino@exemplo.test"}
    assert len(mail.outbox) == 1
    assert mail.outbox[0].from_email == "Simple CRM <crm@exemplo.test>"
    assert mail.outbox[0].to == ["destino@exemplo.test"]


def test_falls_back_to_env_then_console(settings, config_api):
    settings.EMAIL_HOST = "smtp.env.test"
    settings.DEFAULT_FROM_EMAIL = "env@exemplo.test"
    config = mailer.active_config()
    assert config.source == "env" and config.host == "smtp.env.test"
    response = config_api.post(TEST_URL, {"to": "x@exemplo.test"}, format="json")
    assert response.json()["source"] == "env"
    assert mail.outbox[0].from_email == "env@exemplo.test"

    config_api.put(URL, {**CONFIG, "enabled": False}, format="json")  # desabilitada no banco: segue o .env
    assert mailer.active_config().source == "env"
    settings.EMAIL_HOST = ""
    assert mailer.active_config().source == "console"


def test_send_mail_helper_with_html(smtp_is_locmem, config_api):
    config_api.put(URL, CONFIG, format="json")
    assert mailer.send_mail("Assunto", "Texto", ["a@b.test", "c@d.test"], html_message="<b>Oi</b>") == 1
    assert mail.outbox[0].alternatives[0][1] == "text/html"


class FakeSMTP:
    """smtplib.SMTP simulado: falha no passo pedido."""

    fail_on = None

    def __init__(self, host, port, **kwargs):
        if self.fail_on == "connect":
            raise ConnectionRefusedError(111, "Connection refused")
        if self.fail_on == "timeout":
            raise socket.timeout("timed out")

    def ehlo(self):
        pass

    def starttls(self, **kwargs):
        pass

    def login(self, user, password):
        if self.fail_on == "auth":
            raise smtplib.SMTPAuthenticationError(535, b"5.7.8 Authentication failed")

    def sendmail(self, *args, **kwargs):
        if self.fail_on == "recipient":
            raise smtplib.SMTPRecipientsRefused({"x@y.test": (550, b"no such user")})
        if self.fail_on == "data":
            raise smtplib.SMTPDataError(554, b"Message rejected")
        return {}

    def quit(self):
        pass

    def close(self):
        pass


@pytest.mark.parametrize(
    ("fail_on", "code", "texts"),
    [
        ("auth", "smtp_auth", {"pt-BR": "recusou o usuário ou a senha", "en": "rejected the username or password",
                               "es": "rechazó el usuario o la contraseña"}),
        ("connect", "smtp_connect", {"pt-BR": "Não foi possível conectar ao servidor SMTP smtp.exemplo.test:2525",
                                     "en": "Could not connect to the SMTP server smtp.exemplo.test:2525",
                                     "es": "No se pudo conectar al servidor SMTP smtp.exemplo.test:2525"}),
        ("timeout", "smtp_timeout", {"pt-BR": "Tempo esgotado", "en": "Timed out", "es": "Se agotó el tiempo"}),
        ("recipient", "smtp_recipient", {"pt-BR": "recusou o destinatário", "en": "rejected the recipient",
                                         "es": "rechazó el destinatario"}),
        ("data", "smtp_error", {"pt-BR": "(554): Message rejected", "en": "(554): Message rejected",
                                "es": "(554): Message rejected"}),
    ],
)
@pytest.mark.parametrize("lang", ["pt-BR", "en", "es"])
def test_smtp_errors_are_translated_without_the_password(manager, monkeypatch, fail_on, code, texts, lang):
    monkeypatch.setattr(FakeSMTP, "fail_on", fail_on)
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    client = client_for(manager, lang)
    client.put(URL, CONFIG, format="json")
    response = client.post(TEST_URL, {"to": "x@y.test"}, format="json")
    assert response.status_code == 400
    body = response.json()
    assert body["ok"] is False and body["code"] == code and body["source"] == "database"
    assert texts[lang] in body["detail"]
    assert SECRET not in response.content.decode()


def test_smtp_success_through_the_real_backend(manager, monkeypatch):
    monkeypatch.setattr(FakeSMTP, "fail_on", None)
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    client = client_for(manager)
    client.put(URL, CONFIG, format="json")
    assert client.post(TEST_URL, {"to": "x@y.test"}, format="json").json()["ok"] is True


# Tela Django /config/email/


def test_screen_requires_configurator(client, user):
    client.force_login(user)
    assert client.get(reverse("email_settings")).status_code == 403


def test_screen_saves_without_echoing_the_password(client, manager):
    client.force_login(manager)
    data = {**CONFIG, "action": "save", "enabled": "on"}
    response = client.post(reverse("email_settings"), data, follow=True)
    assert response.status_code == 200
    html = response.content.decode()
    assert "Configuração de e-mail salva." in html
    assert SECRET not in html
    assert "definida" in html
    assert EmailSettings.load().get_password() == SECRET

    # salvar de novo com a senha em branco mantém a atual; "apagar" remove
    client.post(reverse("email_settings"), {**data, "password": ""})
    assert EmailSettings.load().get_password() == SECRET
    client.post(reverse("email_settings"), {**data, "password": "", "clear_password": "on"})
    assert EmailSettings.load().has_password is False


def test_screen_validation(client, manager):
    client.force_login(manager)
    response = client.post(reverse("email_settings"), {**CONFIG, "action": "save", "enabled": "on", "host": ""})
    assert response.status_code == 200
    assert "Informe o servidor SMTP" in response.content.decode()


def test_screen_sends_test_email(client, manager, smtp_is_locmem):
    obj = EmailSettings(**{k: v for k, v in CONFIG.items() if k != "password"})
    obj.save()
    client.force_login(manager)
    response = client.post(reverse("email_settings"), {"action": "test", "to": "t@exemplo.test"}, follow=True)
    assert "E-mail de teste enviado para t@exemplo.test." in response.content.decode()
    assert mail.outbox[0].to == ["t@exemplo.test"]


def test_screen_shows_smtp_error(client, manager, monkeypatch):
    monkeypatch.setattr(FakeSMTP, "fail_on", "auth")
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    obj = EmailSettings(**{k: v for k, v in CONFIG.items() if k != "password"})
    obj.set_password(SECRET)
    obj.save()
    client.force_login(manager)
    response = client.post(reverse("email_settings"), {"action": "test", "to": "t@exemplo.test"}, follow=True)
    html = response.content.decode()
    assert "recusou o usuário ou a senha" in html and SECRET not in html
