from django import forms

from .models import FormField, Pipeline, Source, Stage, Tag, WebhookEndpoint
from .webhooks import EVENTS

COLOR = forms.TextInput(attrs={"type": "color"})


class PipelineForm(forms.ModelForm):
    class Meta:
        model = Pipeline
        fields = ["name"]


class StageForm(forms.ModelForm):
    class Meta:
        model = Stage
        fields = ["name", "color", "allows_won", "allows_lost"]
        widgets = {"color": COLOR}


class TagForm(forms.ModelForm):
    class Meta:
        model = Tag
        fields = ["name", "color"]
        widgets = {"color": COLOR}


class SourceForm(forms.ModelForm):
    class Meta:
        model = Source
        fields = ["name"]


class WebhookEndpointForm(forms.ModelForm):
    url = forms.URLField(label="URL", max_length=500, assume_scheme="https")
    events = forms.MultipleChoiceField(
        label="eventos", choices=[(e, e) for e in EVENTS], widget=forms.CheckboxSelectMultiple
    )

    class Meta:
        model = WebhookEndpoint
        fields = ["url", "description", "events", "secret", "active"]


class FormFieldForm(forms.ModelForm):
    class Meta:
        model = FormField
        fields = ["label", "type", "options", "required"]
        widgets = {"options": forms.Textarea(attrs={"rows": 3, "placeholder": "Uma opção por linha (só para seleção)"})}
