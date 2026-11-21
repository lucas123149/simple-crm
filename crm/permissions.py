"""Permissões da API (DRF) baseadas nos papéis de crm/roles.py.

Dois tipos de cliente usam a API:
- integrações, autenticadas por token: o token só vale para quem tem o papel Desenvolvedor;
- o frontend (React), autenticado pela sessão do navegador (cookie + CSRF): vale o papel
  de cada rota, como nas telas (Vendedor, Supervisor, Configurador), sem exigir Desenvolvedor.
"""

from django.utils.translation import gettext_lazy as _
from rest_framework import permissions
from rest_framework.authentication import TokenAuthentication

from .roles import CONFIGURATOR, DEVELOPER, SELLER, SUPERVISOR


class TokenRequiresDeveloper(permissions.BasePermission):
    message = _("Token de API só é aceito para usuários com o papel Desenvolvedor.")

    def has_permission(self, request, view):
        if isinstance(request.successful_authenticator, TokenAuthentication):
            return request.user.has_perm(DEVELOPER)
        return True


def _role(perm, safe_ok=False):
    class HasRole(permissions.BasePermission):
        message = _("Seu usuário não tem o papel necessário para esta operação.")

        def has_permission(self, request, view):
            if safe_ok and request.method in permissions.SAFE_METHODS:
                return True
            return bool(request.user and request.user.has_perm(perm))

    HasRole.__name__ = f"Has_{perm.split('.')[-1]}"
    return HasRole


IsDeveloper = _role(DEVELOPER)
IsSeller = _role(SELLER)
IsSupervisor = _role(SUPERVISOR)
IsConfigurator = _role(CONFIGURATOR)
# Leitura liberada para qualquer usuário autenticado; escrita exige o papel.
SellerWrites = _role(SELLER, safe_ok=True)
ConfiguratorWrites = _role(CONFIGURATOR, safe_ok=True)

BASE = [permissions.IsAuthenticated, TokenRequiresDeveloper]
