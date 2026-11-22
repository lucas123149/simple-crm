"""Configuração do simple-crm. Tudo vem de variáveis de ambiente (veja .env.example)."""

import os
import tempfile
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent


def env_bool(name, default=False):
    return os.environ.get(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


def env_list(name, default=""):
    return [item.strip() for item in os.environ.get(name, default).split(",") if item.strip()]


DEBUG = env_bool("DJANGO_DEBUG")
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY") or ("dev-insecure-key" if DEBUG else "")
if not SECRET_KEY:
    raise ImproperlyConfigured("Defina DJANGO_SECRET_KEY (veja .env.example).")

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")
CSRF_TRUSTED_ORIGINS = env_list("DJANGO_CSRF_TRUSTED_ORIGINS")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework.authtoken",
    "drf_spectacular",
    "crm",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.locale.LocaleMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "HOST": os.environ.get("POSTGRES_HOST", "localhost"),
        "PORT": os.environ.get("POSTGRES_PORT", "5432"),
        "NAME": os.environ.get("POSTGRES_DB", "simplecrm"),
        "USER": os.environ.get("POSTGRES_USER", "simplecrm"),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", ""),
        # Cada requisição roda numa transação: webhooks saem só depois do commit.
        "ATOMIC_REQUESTS": True,
    }
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "pt-br"
# Mensagens da API seguem o Accept-Language (LocaleMiddleware); fora destes, pt-BR.
LANGUAGES = [("pt-br", "Português (Brasil)"), ("en", "English"), ("es", "Español")]
LOCALE_PATHS = [BASE_DIR / "locale"]
TIME_ZONE = os.environ.get("TZ_NAME", "America/Sao_Paulo")
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
# Uploads (fotos de perfil). No compose, /app/media é um volume (serviço web).
MEDIA_URL = "media/"
MEDIA_ROOT = Path(os.environ.get("MEDIA_ROOT", BASE_DIR / "media"))
AVATAR_MAX_MB = float(os.environ.get("AVATAR_MAX_MB", "2"))
DATA_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024

STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"},
}

# As telas ficam no front React; o Django só serve admin, contas (login/reset de senha) e a API.
FRONTEND_URL = os.environ.get("FRONTEND_URL") or "http://localhost:5180"
LOGIN_URL = "login"
LOGIN_REDIRECT_URL = FRONTEND_URL
LOGOUT_REDIRECT_URL = FRONTEND_URL

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.TokenAuthentication",
        "crm.authentication.SessionAuthentication",
    ],
    # Token: só para o papel Desenvolvedor. Sessão (frontend): vale o papel de cada rota.
    # Veja crm/permissions.py.
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
        "crm.permissions.TokenRequiresDeveloper",
    ],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 50,
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    # Só os endpoints públicos (/api/v1/public/...) usam AnonRateThrottle.
    "DEFAULT_THROTTLE_RATES": {"anon": os.environ.get("PUBLIC_THROTTLE_RATE", "20/min")},
    # Proxies na frente do Django que acrescentam X-Forwarded-For (o nginx do front: 1).
    # 0 = usa o IP da conexão (não dá para falsificar pelo cabeçalho).
    "NUM_PROXIES": int(os.environ.get("API_NUM_PROXIES", "0")),
}

SPECTACULAR_SETTINGS = {
    "TITLE": "simple-crm API",
    "DESCRIPTION": "CRM simples com funil de etapas, ganho/perda, formulário por funil, relatórios, tags, webhooks e entrada de mensagens.",
    "VERSION": "0.3.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "LICENSE": {"name": "AGPL-3.0-only", "url": "https://www.gnu.org/licenses/agpl-3.0.html"},
}

# Marca exibida pelo front (GET /api/v1/config/, público). Por enquanto vem do .env;
# no SaaS, deve virar configuração por tenant (veja crm/branding.py).
BRAND = {
    "app_name": os.environ.get("BRAND_APP_NAME", "simple-crm"),
    "logo_url": os.environ.get("BRAND_LOGO_URL", "") or None,
    "brand_color": os.environ.get("BRAND_COLOR", "#4F46E5"),
    "currency": os.environ.get("BRAND_CURRENCY", "BRL"),
    "default_locale": os.environ.get("BRAND_DEFAULT_LOCALE", "pt-BR"),
    "login_footer": os.environ.get("BRAND_LOGIN_FOOTER", ""),
}

WEBHOOK_TIMEOUT = float(os.environ.get("WEBHOOK_TIMEOUT", "5"))
WEBHOOKS_SYNC = env_bool("WEBHOOKS_SYNC")

# Dias sem atualização para o front marcar um negócio aberto como "parado" (GET /api/v1/config/).
CRM_STALE_DAYS = max(int(os.environ.get("CRM_STALE_DAYS", "14")), 1)

# Cache em arquivo: os workers do gunicorn (mesmo container) dividem os contadores do
# limite por IP dos endpoints públicos. Com locmem cada worker contaria sozinho.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.filebased.FileBasedCache",
        "LOCATION": os.environ.get("CACHE_DIR") or os.path.join(tempfile.gettempdir(), "simple-crm-cache"),
    }
}

# Captura pública de leads e rastreio de visitas de campanha (/api/v1/public/...).
# Desligado por padrão: ligue só quando houver um formulário/landing page usando.
PUBLIC_LEADS_ENABLED = env_bool("PUBLIC_LEADS_ENABLED")
# Salt do hash das visitas (IP + dia); vazio = derivado do SECRET_KEY.
CAMPAIGN_VISIT_SALT = os.environ.get("CAMPAIGN_VISIT_SALT", "")

# E-mail. A configuração feita em Configurações › E-mail (banco) tem prioridade; sem ela,
# valem estas variáveis; sem EMAIL_HOST, os e-mails só aparecem no log (console).
EMAIL_HOST = os.environ.get("EMAIL_HOST", "")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = env_bool("EMAIL_USE_TLS", True)
EMAIL_USE_SSL = env_bool("EMAIL_USE_SSL")
if EMAIL_USE_SSL:
    EMAIL_USE_TLS = False
EMAIL_TIMEOUT = int(os.environ.get("EMAIL_TIMEOUT", "10"))
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "simple-crm <no-reply@localhost>")
EMAIL_BACKEND = (
    "django.core.mail.backends.smtp.EmailBackend" if EMAIL_HOST else "django.core.mail.backends.console.EmailBackend"
)
# Chave para criptografar a senha SMTP salva no banco. Vazio = derivada do DJANGO_SECRET_KEY
# (trocar o SECRET_KEY obriga a digitar a senha de novo).
EMAIL_ENCRYPTION_KEY = os.environ.get("EMAIL_ENCRYPTION_KEY", "")
WEBHOOK_MAX_ATTEMPTS = int(os.environ.get("WEBHOOK_MAX_ATTEMPTS", "6"))
WEBHOOK_RETRY_BASE_SECONDS = float(os.environ.get("WEBHOOK_RETRY_BASE_SECONDS", "30"))

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": os.environ.get("LOG_LEVEL", "INFO")},
}
