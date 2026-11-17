import re

E164_RE = re.compile(r"^\+[1-9]\d{7,14}$")


def normalize_phone(value):
    """Deixa só dígitos e um '+' inicial. Sem '+', assume que já vem com DDI."""
    value = (value or "").strip()
    if not value:
        return ""
    digits = re.sub(r"\D", "", value)
    return f"+{digits}" if digits else ""


def is_e164(value):
    return bool(E164_RE.match(value or ""))
