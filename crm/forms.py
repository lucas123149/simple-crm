from django import forms

from .models import Contact, Deal, EmailSettings, FormField, Pipeline, Profile, Source, Stage, Tag, WebhookEndpoint
from .pipeline_form import add_fields, collect
from .roles import can_assign_owner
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


class DealForm(forms.ModelForm):
    """Negócio + campos do formulário do funil (prefixo form_)."""

    class Meta:
        model = Deal
        fields = ["title", "contact", "stage", "source", "phone", "email", "value", "recurring_value", "owner", "tags"]
        widgets = {
            "tags": forms.CheckboxSelectMultiple,
            "phone": forms.TextInput(attrs={"placeholder": "+5511999990000"}),
        }

    def __init__(self, *args, pipeline, user=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.pipeline = pipeline
        if user is not None and not can_assign_owner(user):  # vendedor: responsável é sempre ele
            self.fields["owner"].queryset = self.fields["owner"].queryset.filter(pk=user.pk)
            self.fields["owner"].disabled = True  # vale o responsável da instância (o próprio vendedor)
        self.fields["stage"].queryset = pipeline.stages.all()
        self.fields["stage"].empty_label = None
        self.fields["stage"].label_from_instance = lambda stage: stage.name
        self.fields["contact"].queryset = Contact.objects.order_by("name")
        for name in ("value", "recurring_value"):
            self.fields[name].required = False
        self.standard_names = list(self.fields)
        self.pipeline_pairs = add_fields(self, pipeline)

    def standard_fields(self):
        return [self[name] for name in self.standard_names]

    def pipeline_fields(self):
        return [self[name] for _, name in self.pipeline_pairs]

    def clean_value(self):
        return self.cleaned_data.get("value") or 0

    def clean_recurring_value(self):
        return self.cleaned_data.get("recurring_value") or 0

    def save(self, commit=True):
        self.instance.form_data = collect(self.pipeline_pairs, self.cleaned_data, previous=self.instance.form_data)
        return super().save(commit=commit)


class ProfileForm(forms.Form):
    first_name = forms.CharField(label="Nome", max_length=150, required=False)
    last_name = forms.CharField(label="Sobrenome", max_length=150, required=False)
    avatar = forms.ImageField(
        label="Foto", required=False, help_text="JPEG, PNG ou WebP.",
        widget=forms.ClearableFileInput(attrs={"accept": "image/jpeg,image/png,image/webp"}),
    )
    remove_avatar = forms.BooleanField(label="Remover foto atual", required=False)

    def clean_avatar(self):
        avatar = self.cleaned_data.get("avatar")
        if avatar:
            for validator in Profile._meta.get_field("avatar").validators:
                validator(avatar)
        return avatar


class CurrentPasswordMixin:
    """Alterações críticas pedem a senha atual (conferida com check_password)."""

    def clean_current_password(self):
        password = self.cleaned_data.get("current_password", "")
        if not self.user.check_password(password):
            raise forms.ValidationError("Senha atual incorreta.")
        return password


class EmailChangeForm(CurrentPasswordMixin, forms.Form):
    email = forms.EmailField(label="Novo e-mail")
    current_password = forms.CharField(label="Senha atual", widget=forms.PasswordInput)

    def __init__(self, user, *args, **kwargs):
        self.user = user
        super().__init__(*args, **kwargs)


class EmailSettingsForm(forms.ModelForm):
    password = forms.CharField(
        label="Senha", required=False, strip=False, widget=forms.PasswordInput(render_value=False),
        help_text="Deixe em branco para manter a senha atual.",
    )
    clear_password = forms.BooleanField(label="Apagar a senha salva", required=False)

    class Meta:
        model = EmailSettings
        fields = ["enabled", "backend", "host", "port", "security", "username", "from_email", "from_name"]

    def save(self, commit=True):
        if self.cleaned_data.get("clear_password"):
            self.instance.set_password("")
        elif self.cleaned_data.get("password"):
            self.instance.set_password(self.cleaned_data["password"])
        return super().save(commit=commit)


class TestEmailForm(forms.Form):
    to = forms.EmailField(label="Enviar e-mail de teste para")

