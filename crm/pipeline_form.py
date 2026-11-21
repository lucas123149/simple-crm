"""Formulário padrão do funil: monta os campos Django a partir de FormField e valida
as respostas guardadas em Deal.form_data (usado pela UI e pela API)."""

from django import forms
from django.core.exceptions import ValidationError
from django.utils.translation import gettext as _

from .models import FormField

YES_NO = [("", "—"), ("true", "Sim"), ("false", "Não")]


def field_name(ff):
    return f"form_{ff.key}"


def django_field(ff):
    kwargs = {"label": ff.label, "required": ff.required}
    if ff.type == FormField.Type.NUMBER:
        return forms.DecimalField(**kwargs)
    if ff.type == FormField.Type.DATE:
        return forms.DateField(widget=forms.DateInput(attrs={"type": "date"}, format="%Y-%m-%d"), **kwargs)
    if ff.type == FormField.Type.SELECT:
        return forms.ChoiceField(choices=[("", "—")] + [(o, o) for o in ff.option_list()], **kwargs)
    if ff.type == FormField.Type.BOOL:
        return forms.TypedChoiceField(choices=YES_NO, coerce=lambda v: v == "true", empty_value=None, **kwargs)
    return forms.CharField(max_length=1000, **kwargs)


def to_input(ff, value):
    """Valor guardado no JSON -> valor de formulário."""
    if value is None:
        return ""
    if ff.type == FormField.Type.BOOL:
        return "true" if value is True or str(value).lower() in ("true", "1", "sim") else "false"
    return str(value)


def to_json(ff, value):
    """Valor limpo do formulário -> valor guardado no JSON (None = sem resposta)."""
    if value in (None, ""):
        return None
    if ff.type == FormField.Type.NUMBER:
        return str(value)
    if ff.type == FormField.Type.DATE:
        return value.isoformat()
    return value


def add_fields(form, pipeline):
    """Acrescenta os campos do funil a um form Django (com valores iniciais do negócio)."""
    pairs = []
    initial = getattr(getattr(form, "instance", None), "form_data", None) or {}
    for ff in pipeline.form_fields.all():
        name = field_name(ff)
        form.fields[name] = django_field(ff)
        form.initial.setdefault(name, to_input(ff, initial.get(ff.key)))
        pairs.append((ff, name))
    return pairs


def collect(pairs, cleaned_data, previous=None):
    """Monta o form_data a partir do cleaned_data, preservando chaves de campos removidos."""
    data = dict(previous or {})
    for ff, name in pairs:
        value = to_json(ff, cleaned_data.get(name))
        if value is None:
            data.pop(ff.key, None)
        else:
            data[ff.key] = value
    return data


def validate_form_data(pipeline, data):
    """Valida um dict {chave: valor} contra o formulário do funil.

    Retorna o dict normalizado ou levanta ValidationError({chave: [mensagens]}).
    """
    data = data or {}
    if not isinstance(data, dict):
        raise ValidationError({"form_data": [_("Envie um objeto {chave: valor}.")]})
    form = forms.Form(data={})
    pairs = add_fields(form, pipeline)
    form.data = {name: to_input(ff, data.get(ff.key)) for ff, name in pairs}
    if not form.is_valid():
        by_name = {name: ff for ff, name in pairs}
        raise ValidationError({by_name[name].key: errs for name, errs in form.errors.items()})
    return collect(pairs, form.cleaned_data, previous=data)


def error_message(pipeline, data):
    """Mensagem única para a UI ("" quando o formulário está ok)."""
    try:
        validate_form_data(pipeline, data)
    except ValidationError as exc:
        labels = {ff.key: ff.label for ff in pipeline.form_fields.all()}
        parts = [f"{labels.get(k, k)}: {' '.join(msgs)}" for k, msgs in exc.message_dict.items()]
        return _("Preencha o formulário do funil.") + " " + " · ".join(parts)
    return ""
