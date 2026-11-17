from django.db.models.signals import m2m_changed
from django.dispatch import receiver

from .models import Contact, Deal, Tag
from .webhooks import emit


def _emit_tag_added(object_type, instance, pk_set):
    for tag in Tag.objects.filter(pk__in=pk_set):
        emit(
            "tag.added",
            {"tag": tag.event_data(), "object": {"type": object_type, "id": instance.pk}},
        )


@receiver(m2m_changed, sender=Contact.tags.through)
def contact_tags_changed(sender, instance, action, pk_set, reverse, **kwargs):
    if action == "post_add" and not reverse and pk_set:
        _emit_tag_added("contact", instance, pk_set)


@receiver(m2m_changed, sender=Deal.tags.through)
def deal_tags_changed(sender, instance, action, pk_set, reverse, **kwargs):
    if action == "post_add" and not reverse and pk_set:
        _emit_tag_added("deal", instance, pk_set)
