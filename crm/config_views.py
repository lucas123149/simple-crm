"""Telas de configuração (funis, etapas, tags, origens) para quem tem permissão.

Substituem o /admin/ do Django no dia a dia. Sem a permissão, a resposta é 403.
"""

from django.contrib import messages
from django.contrib.auth.decorators import login_required, permission_required
from django.core.exceptions import PermissionDenied
from django.http import Http404
from django.db.models import Count
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_POST

from .forms import PipelineForm, SourceForm, StageForm, TagForm
from .models import Pipeline, Source, Stage, Tag

CONFIG_PERMS = ["crm.change_pipeline", "crm.change_tag", "crm.change_source"]
can_edit_pipelines = permission_required("crm.change_pipeline", raise_exception=True)


def can_configure(user):
    return any(user.has_perm(p) for p in CONFIG_PERMS)


@login_required
def config_index(request):
    if not can_configure(request.user):
        raise PermissionDenied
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
    if request.method == "POST":
        if "add_stage" in request.POST:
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
        {"pipeline": pipeline, "form": form, "stage_form": stage_form, "stages": stages},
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


@login_required
@can_edit_pipelines
@require_POST
def stage_move(request, pk):
    """Sobe ou desce a etapa uma posição e renumera a ordem do funil."""
    stage = get_object_or_404(Stage, pk=pk)
    stages = list(stage.pipeline.stages.all())
    i = stages.index(stage)
    j = i - 1 if request.POST.get("direction") == "up" else i + 1
    if 0 <= j < len(stages):
        stages[i], stages[j] = stages[j], stages[i]
    for order, s in enumerate(stages):
        if s.order != order:
            Stage.objects.filter(pk=s.pk).update(order=order)
    return redirect("pipeline_edit", pk=stage.pipeline_id)


# Cadastros simples (nome/cor): tags e origens usam as mesmas telas.
SIMPLE = {
    "tags": {"model": Tag, "form": TagForm, "perm": "crm.change_tag", "title": "Tags", "singular": "tag"},
    "origens": {"model": Source, "form": SourceForm, "perm": "crm.change_source", "title": "Origens", "singular": "origem"},
}


def _simple_config(request, kind):
    cfg = SIMPLE.get(kind)
    if cfg is None:
        raise Http404
    if not request.user.has_perm(cfg["perm"]):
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
