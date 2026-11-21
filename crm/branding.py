"""Marca exibida pelo front (nome, logo, cor, moeda, idioma padrão, rodapé do login).

Hoje vem de settings.BRAND (variáveis BRAND_* do .env). Quando houver multi-tenant,
basta trocar get_brand() para buscar a configuração do tenant da requisição.
"""

import re

from django.conf import settings

DEFAULTS = {
    "app_name": "simple-crm",
    "logo_url": None,
    "brand_color": "#4F46E5",
    "currency": "BRL",
    "default_locale": "pt-BR",
    "login_footer": "",
}
HEX_COLOR = re.compile(r"^#(?:[0-9a-fA-F]{3}){1,2}$")
CURRENCY = re.compile(r"^[A-Z]{3}$")


def get_brand(request=None):
    brand = {**DEFAULTS, **getattr(settings, "BRAND", {})}
    if not HEX_COLOR.match(brand["brand_color"] or ""):
        brand["brand_color"] = DEFAULTS["brand_color"]
    brand["currency"] = (brand["currency"] or "").strip().upper()
    if not CURRENCY.match(brand["currency"]):
        brand["currency"] = DEFAULTS["currency"]
    brand["app_name"] = brand["app_name"] or DEFAULTS["app_name"]
    brand["logo_url"] = brand["logo_url"] or None
    return brand
