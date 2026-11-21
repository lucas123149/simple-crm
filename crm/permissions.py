"""Permissões da API (DRF) baseadas nos papéis de crm/roles.py."""

from rest_framework import permissions

from .roles import CONFIGURATOR, DEVELOPER, SELLER, SUPERVISOR


def _role(perm, safe_ok=False):
    class HasRole(permissions.BasePermission):
        message = "Seu usuário não tem o papel necessário para esta operação."

        def has_permission(self, request, view):
            if safe_ok and request.method in permissions.SAFE_METHODS:
                return True
            return bool(request.user and request.user.has_perm(perm))

    HasRole.__name__ = f"Has_{perm.split('.')[-1]}"
    return HasRole


# Toda a API (inclusive o inbound) exige o papel Desenvolvedor.
IsDeveloper = _role(DEVELOPER)
# Escritas em negócios/contatos/atividades exigem Vendedor; em configurações, Configurador.
SellerWrites = _role(SELLER, safe_ok=True)
ConfiguratorWrites = _role(CONFIGURATOR, safe_ok=True)
IsSupervisor = _role(SUPERVISOR)
