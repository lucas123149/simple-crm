"""Papéis do simple-crm: 4 permissões customizadas, cada uma num grupo.

Todo grupo inclui Vendedor; usuário novo entra em Vendedores automaticamente.
Superusuário tem tudo.
"""

from django.contrib.auth.decorators import permission_required

SELLER = "crm.role_seller"
SUPERVISOR = "crm.role_supervisor"
CONFIGURATOR = "crm.role_configurator"
DEVELOPER = "crm.role_developer"

# (codename, descrição) — usados em Role.Meta.permissions
PERMISSIONS = [
    ("role_seller", "Vendedor: cria e trabalha negócios"),
    ("role_supervisor", "Supervisor: acessa relatórios e exportações"),
    ("role_configurator", "Configurador: edita funis, tags, origens, formulários e webhooks"),
    ("role_developer", "Desenvolvedor: acessa a API e as configurações avançadas"),
]

SELLERS_GROUP = "Vendedores"
# grupo -> codenames
GROUPS = {
    SELLERS_GROUP: ["role_seller"],
    "Supervisores": ["role_seller", "role_supervisor"],
    "Configuradores": ["role_seller", "role_configurator"],
    "Desenvolvedores": ["role_seller", "role_developer"],
}
LEGACY_GROUP = "Gestores"  # versão anterior; membros migram para Configuradores


def sees_all_deals(user):
    """Supervisor, Configurador, Desenvolvedor (ou superusuário) veem todos os negócios;
    o vendedor puro, só os em que é o responsável."""
    return any(user.has_perm(perm) for perm in (SUPERVISOR, CONFIGURATOR, DEVELOPER))


def visible_deals(qs, user):
    """`qs` pode ser um manager (Deal.objects, contact.deals): sempre devolve um QuerySet."""
    return qs.all() if sees_all_deals(user) else qs.filter(owner=user)


def can_assign_owner(user):
    """Quem vê todos os negócios escolhe o responsável; o vendedor puro só pode ser ele mesmo."""
    return sees_all_deals(user)


def role_required(perm):
    return permission_required(perm, raise_exception=True)


def ensure_groups():
    """Cria/atualiza os grupos de papéis (idempotente). Retorna {nome: Group}."""
    from django.contrib.auth.models import Group, Permission

    perms = {p.codename: p for p in Permission.objects.filter(content_type__app_label="crm", codename__startswith="role_")}
    groups = {}
    for name, codenames in GROUPS.items():
        group, _ = Group.objects.get_or_create(name=name)
        group.permissions.set([perms[c] for c in codenames if c in perms])
        groups[name] = group
    legacy = Group.objects.filter(name=LEGACY_GROUP).first()
    if legacy:
        groups["Configuradores"].user_set.add(*legacy.user_set.all())
        legacy.delete()
    return groups


def add_default_role(user):
    from django.contrib.auth.models import Group

    group = Group.objects.filter(name=SELLERS_GROUP).first() or ensure_groups()[SELLERS_GROUP]
    user.groups.add(group)
