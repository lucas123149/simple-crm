from decimal import Decimal

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import ValidationError
from django.db.models import Count, Q, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.http import require_POST

from .forms import DealForm
from .models import Activity, Contact, Deal, Pipeline, Source, Stage, Tag
from .pipeline_form import error_message
from .reports import FILTER_PARAMS, csv_response, filter_deals
from .roles import SELLER, SUPERVISOR, role_required, visible_deals


def _int_param(request, name):
    value = request.GET.get(name, "")
    return int(value) if value.isdigit() else None


@login_required
def board(request):
    pipelines = Pipeline.objects.all()
    pipeline_id = _int_param(request, "pipeline")
    pipeline = (pipelines.filter(pk=pipeline_id).first() if pipeline_id else None) or pipelines.first()
    tag = request.GET.get("tag", "")
    q = request.GET.get("q", "").strip()

    columns = []
    if pipeline:
        deals = (
            visible_deals(Deal.objects, request.user).filter(pipeline=pipeline, status=Deal.Status.OPEN)
            .select_related("contact", "source", "owner__profile")
            .prefetch_related("tags")
        )
        if tag:
            deals = deals.filter(tags__name=tag)
        if q:
            deals = deals.filter(
                Q(title__icontains=q) | Q(contact__name__icontains=q) | Q(contact__phone__icontains=q)
            )
        deals = list(deals.distinct())
        for stage in pipeline.stages.all():
            stage_deals = [d for d in deals if d.stage_id == stage.id]
            columns.append({"stage": stage, "deals": stage_deals, "total": sum((d.value for d in stage_deals), Decimal(0))})

    return render(
        request,
        "crm/board.html",
        {"pipelines": pipelines, "pipeline": pipeline, "columns": columns, "tags": Tag.objects.all(), "tag": tag, "q": q},
    )


@login_required
@require_POST
@role_required(SELLER)
def deal_move(request):
    deal = get_object_or_404(visible_deals(Deal.objects, request.user), pk=request.POST.get("deal"))
    stage = get_object_or_404(Stage, pk=request.POST.get("stage"))
    if problem := error_message(stage.pipeline, deal.form_data):
        return HttpResponse(problem, status=400, content_type="text/plain; charset=utf-8")
    deal._actor = request.user
    deal.stage = stage
    deal.save()
    next_url = request.POST.get("next")
    if next_url and url_has_allowed_host_and_scheme(next_url, allowed_hosts={request.get_host()}):
        return redirect(next_url)
    return HttpResponse(status=204)


def _render_deal(request, deal, form=None, notice="", error="", status=200):
    """Painel do negócio: fragmento do modal (HTMX) ou página inteira (link direto)."""
    pipeline = deal.pipeline if deal.pk else deal.stage.pipeline
    context = {
        "deal": deal,
        "form": form or DealForm(instance=deal, pipeline=pipeline, user=request.user),
        "notice": notice,
        "error": error,
    }
    if deal.pk:
        context["activities"] = deal.activities.select_related("author")
        context["note_url"] = f"/negocios/{deal.id}/nota/"
    template = "crm/_deal_modal.html" if request.headers.get("HX-Request") else "crm/deal_detail.html"
    response = render(request, template, context, status=status)
    if notice:
        response["HX-Trigger"] = "dealsChanged"  # o kanban se atualiza sozinho
    return response


def _deal_or_404(request, pk):
    qs = Deal.objects.select_related("contact", "stage", "pipeline", "owner", "source").prefetch_related("tags")
    return get_object_or_404(visible_deals(qs, request.user), pk=pk)


@login_required
@role_required(SELLER)
def deal_new(request):
    """Novo negócio no modal, já com o formulário do funil."""
    pipeline_id = request.POST.get("pipeline") or request.GET.get("pipeline")
    pipeline = get_object_or_404(Pipeline, pk=pipeline_id if str(pipeline_id).isdigit() else 0)
    stage = pipeline.stages.first()
    if stage is None:
        return HttpResponse("O funil não tem etapas.", status=400)
    deal = Deal(stage=stage, owner=request.user)
    if request.method == "POST":
        form = DealForm(request.POST, instance=deal, pipeline=pipeline, user=request.user)
        if form.is_valid():
            deal = form.save(commit=False)
            deal.owner = deal.owner or request.user
            deal.save()
            form.save_m2m()
            if not request.headers.get("HX-Request"):
                return redirect(f"/funil/?pipeline={pipeline.id}")
            return _render_deal(request, _deal_or_404(request, deal.pk), notice="Negócio criado.")
        return _render_deal(request, deal, form=form)
    return _render_deal(
        request, deal, form=DealForm(instance=deal, pipeline=pipeline, user=request.user, initial={"stage": stage})
    )


@login_required
def deal_detail(request, pk):
    return _render_deal(request, _deal_or_404(request, pk))


@login_required
@require_POST
@role_required(SELLER)
def deal_edit(request, pk):
    deal = _deal_or_404(request, pk)
    form = DealForm(request.POST, instance=deal, pipeline=deal.pipeline, user=request.user)
    if not form.is_valid():
        return _render_deal(request, deal, form=form, error="Corrija os campos destacados.")
    deal._actor = request.user
    form.save()
    return _render_deal(request, _deal_or_404(request, pk), notice="Alterações salvas.")


@login_required
@require_POST
@role_required(SELLER)
def deal_status(request, pk, action):
    deal = _deal_or_404(request, pk)
    labels = {"ganhar": "Negócio marcado como ganho.", "perder": "Negócio marcado como perdido.", "reabrir": "Negócio reaberto."}
    try:
        if action == "ganhar":
            deal.mark_won(actor=request.user)
        elif action == "perder":
            deal.mark_lost(request.POST.get("reason", ""), actor=request.user)
        else:
            deal.reopen(actor=request.user)
    except ValidationError as exc:
        if request.headers.get("HX-Request"):
            return _render_deal(request, deal, error=" ".join(exc.messages))
        messages.error(request, " ".join(exc.messages))
        return redirect("deal_detail", pk=deal.pk)
    if request.headers.get("HX-Request"):
        return _render_deal(request, _deal_or_404(request, pk), notice=labels[action])
    messages.success(request, labels[action])
    return redirect("deal_detail", pk=deal.pk)


@login_required
@role_required(SUPERVISOR)
def report(request):
    deals = filter_deals(request.GET)
    totals = deals.aggregate(n=Count("id", distinct=True), value=Sum("value"), recurring=Sum("recurring_value"))
    params = {k: request.GET.get(k, "") for k in FILTER_PARAMS}
    return render(
        request,
        "crm/report.html",
        {
            "deals": deals[:500],
            "totals": totals,
            "params": params,
            "query": request.GET.urlencode(),
            "pipelines": Pipeline.objects.all(),
            "stages": Stage.objects.select_related("pipeline"),
            "tags": Tag.objects.all(),
            "sources": Source.objects.all(),
            "statuses": Deal.Status.choices,
        },
    )


@login_required
@role_required(SUPERVISOR)
def report_csv(request):
    return csv_response(filter_deals(request.GET), f"negocios-{timezone.localdate():%Y-%m-%d}.csv")


@login_required
def contact_list(request):
    q = request.GET.get("q", "").strip()
    tag = request.GET.get("tag", "")
    contacts = Contact.objects.prefetch_related("tags")
    if q:
        contacts = contacts.filter(
            Q(name__icontains=q) | Q(phone__icontains=q) | Q(email__icontains=q) | Q(company__icontains=q)
        )
    if tag:
        contacts = contacts.filter(tags__name=tag)
    return render(
        request,
        "crm/contact_list.html",
        {"contacts": contacts.distinct()[:200], "q": q, "tag": tag, "tags": Tag.objects.all()},
    )


@login_required
def contact_detail(request, pk):
    contact = get_object_or_404(Contact, pk=pk)
    deals = visible_deals(contact.deals, request.user)
    activities = Activity.objects.filter(Q(contact=contact) | Q(deal__contact=contact))
    activities = activities.filter(Q(deal__isnull=True) | Q(deal__in=deals)).select_related("author", "deal")
    return render(
        request,
        "crm/contact_detail.html",
        {
            "contact": contact,
            "deals": deals.select_related("stage"),
            "activities": activities.distinct(),
            "note_url": f"/contatos/{contact.id}/nota/",
        },
    )


@login_required
@require_POST
@role_required(SELLER)
def add_note(request, kind, pk):
    text = request.POST.get("text", "").strip()
    if kind == "contato":
        contact, deal = get_object_or_404(Contact, pk=pk), None
        back = f"/contatos/{pk}/"
    else:
        deal = get_object_or_404(visible_deals(Deal.objects, request.user), pk=pk)
        contact = deal.contact
        back = f"/negocios/{pk}/"
    if text:
        Activity.objects.create(contact=contact, deal=deal, kind=Activity.Kind.NOTE, text=text, author=request.user)
    if request.headers.get("HX-Request"):
        if deal:
            activities = deal.activities.select_related("author")
        else:
            activities = Activity.objects.filter(Q(contact=contact) | Q(deal__contact=contact))
            activities = activities.filter(Q(deal__isnull=True) | Q(deal__in=visible_deals(Deal.objects, request.user)))
            activities = activities.distinct()
        return render(request, "crm/_timeline.html", {"activities": activities})
    return redirect(back)
