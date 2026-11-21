from django.apps import AppConfig
from django.db.models.signals import post_migrate


def ensure_role_groups(sender, **kwargs):
    from .roles import ensure_groups

    ensure_groups()


class CrmConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "crm"
    verbose_name = "CRM"

    def ready(self):
        from . import signals  # noqa: F401

        post_migrate.connect(ensure_role_groups, sender=self)
