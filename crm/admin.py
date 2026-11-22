from django import forms
from django.contrib import admin

from .models import Activity, Campaign, Contact, Deal, Pipeline, Source, Stage, Tag, WebhookDelivery, WebhookEndpoint
from .webhooks import EVENTS

admin.site.site_header = "simple-crm"
admin.site.site_title = "simple-crm"


class WebhookEndpointForm(forms.ModelForm):
    url = forms.URLField(label="URL", max_length=500, assume_scheme="https")
    events = forms.MultipleChoiceField(
        label="eventos", choices=[(e, e) for e in EVENTS], widget=forms.CheckboxSelectMultiple
    )

    class Meta:
        model = WebhookEndpoint
        fields = ["url", "description", "events", "secret", "active"]


@admin.register(Tag)
class TagAdmin(admin.ModelAdmin):
    list_display = ["name", "color"]
    search_fields = ["name"]


@admin.register(Source)
class SourceAdmin(admin.ModelAdmin):
    search_fields = ["name"]


@admin.register(Campaign)
class CampaignAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "active", "valid_from", "valid_until", "max_uses", "owner", "source"]
    search_fields = ["code", "name"]


@admin.register(Contact)
class ContactAdmin(admin.ModelAdmin):
    list_display = ["name", "phone", "email", "company", "created_at"]
    search_fields = ["name", "phone", "email", "company"]
    list_filter = ["tags"]
    filter_horizontal = ["tags"]


class StageInline(admin.TabularInline):
    model = Stage
    extra = 0


@admin.register(Pipeline)
class PipelineAdmin(admin.ModelAdmin):
    list_display = ["name", "created_at"]
    inlines = [StageInline]


@admin.register(Deal)
class DealAdmin(admin.ModelAdmin):
    list_display = ["title", "contact", "pipeline", "stage", "status", "value", "owner", "updated_at"]
    list_filter = ["status", "pipeline", "stage", "source", "tags"]
    search_fields = ["title", "contact__name"]
    filter_horizontal = ["tags"]
    autocomplete_fields = ["contact"]

    def save_model(self, request, obj, form, change):
        obj._actor = request.user
        super().save_model(request, obj, form, change)


@admin.register(Activity)
class ActivityAdmin(admin.ModelAdmin):
    list_display = ["created_at", "kind", "contact", "deal", "channel", "short_text"]
    list_filter = ["kind", "channel"]
    search_fields = ["text", "external_id"]

    @admin.display(description="texto")
    def short_text(self, obj):
        return obj.text[:80]


@admin.register(WebhookEndpoint)
class WebhookEndpointAdmin(admin.ModelAdmin):
    form = WebhookEndpointForm
    list_display = ["url", "description", "active", "created_at"]


@admin.register(WebhookDelivery)
class WebhookDeliveryAdmin(admin.ModelAdmin):
    list_display = ["created_at", "endpoint", "event", "status_code", "success", "attempts", "next_attempt_at"]
    list_filter = ["success", "event"]
    readonly_fields = [
        "endpoint", "event", "payload", "body", "status_code", "response", "success", "attempts",
        "next_attempt_at", "last_attempt_at", "created_at",
    ]
