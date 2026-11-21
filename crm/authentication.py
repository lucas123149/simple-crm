"""Sessão do DRF com a mensagem de CSRF traduzida (a padrão vem só em inglês)."""

from django.utils.translation import gettext as _
from drf_spectacular.authentication import SessionScheme as OpenApiSessionScheme
from rest_framework import authentication, exceptions


class SessionAuthentication(authentication.SessionAuthentication):
    def enforce_csrf(self, request):
        try:
            super().enforce_csrf(request)
        except exceptions.PermissionDenied:
            message = _("Falha na verificação CSRF. Recarregue a página e tente de novo.")
            raise exceptions.PermissionDenied(message, code="csrf_failed") from None


class SessionScheme(OpenApiSessionScheme):
    """Documenta no OpenAPI a sessão acima como cookie (igual à do DRF)."""

    target_class = "crm.authentication.SessionAuthentication"
