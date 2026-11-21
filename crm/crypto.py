"""Criptografia simétrica (Fernet) para segredos guardados no banco, como a senha SMTP."""

import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings


def _fernet():
    # EMAIL_ENCRYPTION_KEY (qualquer texto) ou, sem ela, o SECRET_KEY: vira uma chave de 32 bytes.
    secret = settings.EMAIL_ENCRYPTION_KEY or settings.SECRET_KEY
    key = base64.urlsafe_b64encode(hashlib.sha256(f"simple-crm:{secret}".encode()).digest())
    return Fernet(key)


def encrypt(value):
    return _fernet().encrypt(value.encode()).decode() if value else ""


def decrypt(token):
    """Devolve o texto ou "" se não houver valor ou se a chave mudou (aí é preciso salvar de novo)."""
    if not token:
        return ""
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        return ""
