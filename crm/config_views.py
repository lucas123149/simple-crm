"""Telas de configuração. Funis, etapas, tags, origens, formulários, webhooks e e-mail
exigem o papel Configurador; tokens da API e IA exigem Desenvolvedor. Sem o papel: 403.
"""

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.http import Http404
from django.db.models import Count
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_POST

from .forms import (
    EmailSettingsForm,
    FormFieldForm,
    PipelineForm,
    SourceForm,
    StageForm,
    TagForm,
    TestEmailForm,
    WebhookEndpointForm,
)
from .mailer import active_config, describe_error, send_test
from .models import EmailSettings, FormField, Pipeline, Source, Stage, Tag, WebhookDelivery, WebhookEndpoint
from .roles import CONFIGURATOR, DEVELOPER, role_required
from .webhooks import schedule_resend

can_edit_pipelines = can_edit_webhooks = role_required(CONFIGURATOR)


@login_required
@role_required(CONFIGURATOR)
def config_index(request):
    pipelines = Pipeline.objects.annotate(n_stages=Count("stages", distinct=True), n_deals=Count("deals", distinct=True))
    return render(request, "crm/config_index.html", {"pipelines": pipelines, "form": PipelineForm()})


@login_required
@can_edit_pipelines
@require_POST
def pipeline_create(request):
    form = PipelineForm(request.POST)
    if form.is_valid():
        pipeline = form.save()
        messages.success(request, f"Funil \"{pipeline.name}\" criado. Agora adicione as etapas.")
        return redirect("pipeline_edit", pk=pipeline.pk)
    messages.error(request, "Informe o nome do funil.")
    return redirect("config")


@login_required
@can_edit_pipelines
def pipeline_edit(request, pk):
    pipeline = get_object_or_404(Pipeline, pk=pk)
    form, stage_form = PipelineForm(instance=pipeline), StageForm(initial={"allows_lost": True})
    field_form = FormFieldForm()
    if request.method == "POST":
        if "add_field" in request.POST:
            field_form = FormFieldForm(request.POST, instance=FormField(pipeline=pipeline))
            if field_form.is_valid():
                field = field_form.save(commit=False)
                field.order = pipeline.form_fields.count()
                field.save()
                messages.success(request, f"Campo \"{field.label}\" adicionado ao formulário.")
                return redirect("pipeline_edit", pk=pk)
        elif "add_stage" in request.POST:
            stage_form = StageForm(request.POST)
            if stage_form.is_valid():
                stage = stage_form.save(commit=False)
                stage.pipeline = pipeline
                stage.order = pipeline.stages.count()
                stage.save()
                messages.success(request, f"Etapa \"{stage.name}\" adicionada.")
                return redirect("pipeline_edit", pk=pk)
        else:
            form = PipelineForm(request.POST, instance=pipeline)
            if form.is_valid():
                form.save()
                messages.success(request, "Funil salvo.")
                return redirect("pipeline_edit", pk=pk)
    stages = pipeline.stages.annotate(n_deals=Count("deals"))
    return render(
        request,
        "crm/config_pipeline.html",
        {
            "pipeline": pipeline,
            "form": form,
            "stage_form": stage_form,
            "stages": stages,
            "field_form": field_form,
            "fields": pipeline.form_fields.all(),
        },
    )


@login_required
@can_edit_pipelines
@require_POST
def pipeline_delete(request, pk):
    pipeline = get_object_or_404(Pipeline, pk=pk)
    if pipeline.deals.exists():
        messages.error(request, "O funil tem negócios; mova ou exclua os negócios antes.")
        return redirect("pipeline_edit", pk=pk)
    pipeline.delete()
    messages.success(request, f"Funil \"{pipeline.name}\" excluído.")
    return redirect("config")


@login_required
@can_edit_pipelines
def stage_edit(request, pk):
    stage = get_object_or_404(Stage.objects.select_related("pipeline"), pk=pk)
    form = StageForm(request.POST or None, instance=stage)
    if request.method == "POST" and form.is_valid():
        form.save()
        messages.success(request, f"Etapa \"{stage.name}\" salva.")
        return redirect("pipeline_edit", pk=stage.pipeline_id)
    return render(request, "crm/config_stage.html", {"stage": stage, "form": form})


@login_required
@can_edit_pipelines
@require_POST
def stage_delete(request, pk):
    stage = get_object_or_404(Stage, pk=pk)
    n_deals = stage.deals.count()
    if n_deals:
        messages.error(request, f"A etapa \"{stage.name}\" tem {n_deals} negócio(s); mova-os antes de excluir.")
    else:
        stage.delete()
        messages.success(request, f"Etapa \"{stage.name}\" excluída.")
    return redirect("pipeline_edit", pk=stage.pipeline_id)


def _move(obj, siblings, direction):
    """Sobe ou desce `obj` uma posição entre `siblings` e renumera o campo `order`."""
    items = list(siblings)
    i = items.index(obj)
    j = i - 1 if direction == "up" else i + 1
    if 0 <= j < len(items):
        items[i], items[j] = items[j], items[i]
    for order, item in enumerate(items):
        if item.order != order:
            type(item).objects.filter(pk=item.pk).update(order=order)


@login_required
@can_edit_pipelines
@require_POST
def stage_move(request, pk):
    stage = get_object_or_404(Stage, pk=pk)
    _move(stage, stage.pipeline.stages.all(), request.POST.get("direction"))
    return redirect("pipeline_edit", pk=stage.pipeline_id)


@login_required
@can_edit_pipelines
def field_edit(request, pk):
    field = get_object_or_404(FormField.objects.select_related("pipeline"), pk=pk)
    form = FormFieldForm(request.POST or None, instance=field)
    if request.method == "POST" and form.is_valid():
        form.save()
        messages.success(request, f"Campo \"{field.label}\" salvo.")
        return redirect("pipeline_edit", pk=field.pipeline_id)
    return render(request, "crm/config_field.html", {"field": field, "form": form})


@login_required
@can_edit_pipelines
@require_POST
def field_delete(request, pk):
    field = get_object_or_404(FormField, pk=pk)
    field.delete()
    messages.success(request, f"Campo \"{field.label}\" removido (respostas antigas continuam guardadas nos negócios).")
    return redirect("pipeline_edit", pk=field.pipeline_id)


@login_required
@can_edit_pipelines
@require_POST
def field_move(request, pk):
    field = get_object_or_404(FormField, pk=pk)
    _move(field, field.pipeline.form_fields.all(), request.POST.get("direction"))
    return redirect("pipeline_edit", pk=field.pipeline_id)


# Cadastros simples (nome/cor): tags e origens usam as mesmas telas.
SIMPLE = {
    "tags": {"model": Tag, "form": TagForm, "title": "Tags", "singular": "tag"},
    "origens": {"model": Source, "form": SourceForm, "title": "Origens", "singular": "origem"},
}


def _simple_config(request, kind):
    cfg = SIMPLE.get(kind)
    if cfg is None:
        raise Http404
    if not request.user.has_perm(CONFIGURATOR):
        raise PermissionDenied
    return {**cfg, "kind": kind}


@login_required
def simple_list(request, kind):
    cfg = _simple_config(request, kind)
    form = cfg["form"](request.POST or None)
    if request.method == "POST" and form.is_valid():
        obj = form.save()
        messages.success(request, f"{cfg['singular'].capitalize()} \"{obj}\" criada.")
        return redirect("simple_list", kind=kind)
    objects = cfg["model"].objects.annotate(n_deals=Count("deals"))
    return render(request, "crm/config_simple.html", {"cfg": cfg, "form": form, "objects": objects})


@login_required
def simple_edit(request, kind, pk):
    cfg = _simple_config(request, kind)
    obj = get_object_or_404(cfg["model"], pk=pk)
    form = cfg["form"](request.POST or None, instance=obj)
    if request.method == "POST" and form.is_valid():
        form.save()
        messages.success(request, f"{cfg['singular'].capitalize()} \"{obj}\" salva.")
        return redirect("simple_list", kind=kind)
    return render(request, "crm/config_simple_edit.html", {"cfg": cfg, "form": form, "obj": obj})


@login_required
@require_POST
def simple_delete(request, kind, pk):
    cfg = _simple_config(request, kind)
    obj = get_object_or_404(cfg["model"], pk=pk)
    obj.delete()
    messages.success(request, f"{cfg['singular'].capitalize()} \"{obj}\" excluída.")
    return redirect("simple_list", kind=kind)


@login_required
@can_edit_webhooks
def webhook_list(request):
    form = WebhookEndpointForm(request.POST or None)
    if request.method == "POST" and form.is_valid():
        endpoint = form.save()
        messages.success(request, f"Webhook {endpoint.url} cadastrado.")
        return redirect("webhook_list")
    deliveries = WebhookDelivery.objects.select_related("endpoint")
    if request.GET.get("estado") == "falhas":
        deliveries = deliveries.filter(success=False)
    return render(
        request,
        "crm/config_webhooks.html",
        {"form": form, "endpoints": WebhookEndpoint.objects.order_by("id"), "deliveries": deliveries[:100]},
    )


@login_required
@can_edit_webhooks
def webhook_edit(request, pk):
    endpoint = get_object_or_404(WebhookEndpoint, pk=pk)
    form = WebhookEndpointForm(request.POST or None, instance=endpoint)
    if request.method == "POST" and form.is_valid():
        form.save()
        messages.success(request, "Webhook salvo.")
        return redirect("webhook_list")
    return render(request, "crm/config_webhook_edit.html", {"form": form, "endpoint": endpoint})


@login_required
@can_edit_webhooks
@require_POST
def webhook_delete(request, pk):
    endpoint = get_object_or_404(WebhookEndpoint, pk=pk)
    endpoint.delete()
    messages.success(request, f"Webhook {endpoint.url} excluído (com o histórico de entregas).")
    return redirect("webhook_list")


@login_required
@can_edit_webhooks
@require_POST
def delivery_resend(request, pk):
    delivery = get_object_or_404(WebhookDelivery.objects.select_related("endpoint"), pk=pk)
    schedule_resend(delivery)
    messages.success(request, f"Entrega #{delivery.pk} ({delivery.event}) reagendada para agora.")
    return redirect("webhook_list")


@login_required
@role_required(DEVELOPER)
def api_tokens(request):
    """Token da API do próprio usuário: gerar/regenerar ou revogar."""
    from rest_framework.authtoken.models import Token

    if request.method == "POST":
        Token.objects.filter(user=request.user).delete()
        if request.POST.get("action") == "generate":
            Token.objects.create(user=request.user)
            messages.success(request, "Novo token gerado. O anterior deixou de funcionar.")
        else:
            messages.success(request, "Token revogado.")
        return redirect("api_tokens")
    token = Token.objects.filter(user=request.user).first()
    return render(request, "crm/config_api.html", {"token": token})


@login_required
@role_required(DEVELOPER)
def ai_settings(request):
    return render(request, "crm/config_ai.html")


@login_required
@role_required(CONFIGURATOR)
def email_settings(request):
    """Conexão de e-mail (SMTP) e envio de teste. A senha nunca volta para a tela."""
    settings_obj = EmailSettings.load()
    action = request.POST.get("action") if request.method == "POST" else None
    form = EmailSettingsForm(request.POST if action == "save" else None, instance=settings_obj)
    test_form = TestEmailForm(request.POST if action == "test" else None, initial={"to": request.user.email})
    if action == "save" and form.is_valid():
        form.save()
        messages.success(request, "Configuração de e-mail salva.")
        return redirect("email_settings")
    if action == "test" and test_form.is_valid():
        config = active_config()
        try:
            send_test(test_form.cleaned_data["to"])
        except Exception as exc:  # mostra o erro traduzido, sem a senha
            messages.error(request, describe_error(exc, config)[1])
        else:
            messages.success(request, f"E-mail de teste enviado para {test_form.cleaned_data['to']}.")
        return redirect("email_settings")
    return render(
        request,
        "crm/config_email.html",
        {"form": form, "test_form": test_form, "settings_obj": settings_obj, "source": active_config().source},
    )

