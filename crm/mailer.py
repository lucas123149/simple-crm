"""Envio de e-mail do app: um único send_mail que usa a configuração ativa.

Ordem: Configurações › E-mail (banco, se habilitada) → variáveis EMAIL_* do .env →
console (só log). Provedores como Resend, Amazon SES, Mailgun e Brevo funcionam pelo
SMTP deles (host, porta, usuário e senha/API key que eles fornecem).
"""

import smtplib
import socket
import ssl
from dataclasses import dataclass, field
from email.utils import formataddr

from django.conf import settings
from django.core.mail import EmailMultiAlternatives, get_connection
from django.utils.translation import gettext as _

BACKENDS = {
    "smtp": "django.core.mail.backends.smtp.EmailBackend",
    "console": "django.core.mail.backends.console.EmailBackend",
}


@dataclass
class MailConfig:
    source: str  # "database" | "env" | "console"
    backend: str  # caminho do backend do Django
    from_email: str
    options: dict = field(default_factory=dict)  # host, port, username, password, use_tls, use_ssl, timeout

    @property
    def host(self):
        return self.options.get("host") or (settings.EMAIL_HOST if self.source == "env" else "")

    @property
    def port(self):
        return self.options.get("port") or (settings.EMAIL_PORT if self.source == "env" else None)


def active_config():
    from .models import EmailSettings

    db = EmailSettings.objects.filter(pk=1, enabled=True).first()
    if db:
        sender = formataddr((db.from_name, db.from_email)) if db.from_name else db.from_email
        options = {}
        if db.backend == EmailSettings.Backend.SMTP:
            options = {
                "host": db.host, "port": db.port, "username": db.username, "password": db.get_password(),
                "use_tls": db.security == EmailSettings.Security.TLS,
                "use_ssl": db.security == EmailSettings.Security.SSL,
                "timeout": settings.EMAIL_TIMEOUT,
            }
        return MailConfig("database", BACKENDS[db.backend], sender or settings.DEFAULT_FROM_EMAIL, options)
    # Sem configuração no banco: o que estiver em settings (EMAIL_* do .env; nos testes, locmem).
    source = "env" if settings.EMAIL_HOST else "console"
    return MailConfig(source, settings.EMAIL_BACKEND, settings.DEFAULT_FROM_EMAIL)


def send_mail(subject, message, to, html_message=None, config=None):
    """Envia um e-mail com a configuração ativa. Levanta a exceção do backend em caso de erro.

    `to` é um endereço ou lista. Pensado para os avisos futuros (troca de e-mail/senha etc.).
    """
    config = config or active_config()
    connection = get_connection(backend=config.backend, fail_silently=False, **config.options)
    recipients = [to] if isinstance(to, str) else list(to)
    email = EmailMultiAlternatives(subject, message, config.from_email, recipients, connection=connection)
    if html_message:
        email.attach_alternative(html_message, "text/html")
    return email.send()


def send_test(to):
    config = active_config()
    send_mail(
        _("Teste de e-mail do simple-crm"),
        _("Se você recebeu esta mensagem, a configuração de e-mail do simple-crm está funcionando."),
        to,
        config=config,
    )
    return config


def describe_error(exc, config):
    """Mensagem curta e traduzida para um erro de envio (nunca inclui a senha)."""
    where = {"host": config.host or "?", "port": config.port or "?"}
    if isinstance(exc, smtplib.SMTPAuthenticationError):
        return "smtp_auth", _("O servidor SMTP recusou o usuário ou a senha.")
    if isinstance(exc, smtplib.SMTPSenderRefused):
        return "smtp_sender", _("O servidor SMTP recusou o remetente; confira o e-mail do remetente.")
    if isinstance(exc, smtplib.SMTPRecipientsRefused):
        return "smtp_recipient", _("O servidor SMTP recusou o destinatário.")
    if isinstance(exc, smtplib.SMTPNotSupportedError):
        return "smtp_unsupported", _(
            "O servidor não suporta o modo pedido (STARTTLS ou autenticação); confira a segurança e a porta."
        )
    if isinstance(exc, ssl.SSLError):
        return "smtp_tls", _("Falha na conexão segura (TLS/SSL); confira a porta e o modo de segurança.")
    if isinstance(exc, (socket.timeout, TimeoutError)):
        return "smtp_timeout", _("Tempo esgotado ao falar com o servidor SMTP %(host)s:%(port)s.") % where
    connect = ("smtp_connect", _("Não foi possível conectar ao servidor SMTP %(host)s:%(port)s.") % where)
    if isinstance(exc, (smtplib.SMTPConnectError, smtplib.SMTPServerDisconnected)):
        return connect
    if isinstance(exc, smtplib.SMTPResponseException):
        error = exc.smtp_error.decode(errors="replace") if isinstance(exc.smtp_error, bytes) else str(exc.smtp_error)
        message = _("O servidor SMTP recusou o envio (%(code)s): %(error)s")
        return "smtp_error", message % {"code": exc.smtp_code, "error": error}
    if isinstance(exc, OSError) and not isinstance(exc, smtplib.SMTPException):  # recusada, DNS, rede
        return connect
    return "smtp_error", _("Falha ao enviar o e-mail: %(error)s") % {"error": exc.__class__.__name__}
