"""Usuários que já existiam ganham o papel Vendedor (grupo Vendedores).

Os demais grupos (Supervisores, Configuradores, Desenvolvedores) e a migração do antigo
grupo Gestores para Configuradores são feitos no post_migrate (crm.roles.ensure_groups).
"""

from django.contrib.auth.management import create_permissions
from django.db import migrations


def existing_users_are_sellers(apps, schema_editor):
    app_config = apps.get_app_config("crm")
    app_config.models_module = True
    create_permissions(app_config, apps=apps, verbosity=0)
    app_config.models_module = None
    Group = apps.get_model("auth", "Group")
    Permission = apps.get_model("auth", "Permission")
    User = apps.get_model("auth", "User")
    group, _ = Group.objects.get_or_create(name="Vendedores")
    group.permissions.add(*Permission.objects.filter(content_type__app_label="crm", codename="role_seller"))
    group.user_set.add(*User.objects.all())


class Migration(migrations.Migration):
    dependencies = [("crm", "0009_roles"), ("auth", "0012_alter_user_first_name_max_length")]

    operations = [migrations.RunPython(existing_users_are_sellers, migrations.RunPython.noop)]
