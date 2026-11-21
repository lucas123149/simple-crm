from django.apps import AppConfig
from django.db.models.signals import post_migrate

# Grupo com permissão de editar funis, etapas, tags, origens etc. pela interface.
MANAGERS_GROUP = "Gestores"
MANAGER_MODELS = ["pipeline", "stage", "formfield", "tag", "source", "webhookendpoint", "webhookdelivery"]


def ensure_managers_group(sender, **kwargs):
    from django.contrib.auth.models import Group, Permission

    group, _ = Group.objects.get_or_create(name=MANAGERS_GROUP)
    codenames = [f"{action}_{model}" for model in MANAGER_MODELS for action in ("add", "change", "delete", "view")]
    group.permissions.add(*Permission.objects.filter(content_type__app_label="crm", codename__in=codenames))


class CrmConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "crm"
    verbose_name = "CRM"

    def ready(self):
        from . import signals  # noqa: F401

        post_migrate.connect(ensure_managers_group, sender=self)
