from decimal import Decimal, InvalidOperation

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import ValidationError
from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.http import require_POST

from .models import Activity, Contact, Deal, Pipeline, Stage, Tag
from .pipeline_form import error_message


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
            Deal.objects.filter(pipeline=pipeline, status=Deal.Status.OPEN)
            .select_related("contact")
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
def deal_move(request):
    deal = get_object_or_404(Deal, pk=request.POST.get("deal"))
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


@login_required
@require_POST
def deal_create(request):
    pipeline = get_object_or_404(Pipeline, pk=request.POST.get("pipeline"))
    stage = pipeline.stages.first()
    title = request.POST.get("title", "").strip()
    if problem := error_message(pipeline, {}):
        messages.error(request, problem)
    elif stage and title:
        try:
            value = Decimal(request.POST.get("value") or 0)
        except InvalidOperation:
            value = Decimal(0)
        Deal.objects.create(title=title, stage=stage, value=value, owner=request.user)
    return redirect(f"/funil/?pipeline={pipeline.id}")


@login_required
def deal_detail(request, pk):
    deal = get_object_or_404(Deal.objects.select_related("contact", "stage", "pipeline", "owner"), pk=pk)
    return render(
        request,
        "crm/deal_detail.html",
        {
            "deal": deal,
            "stages": deal.pipeline.stages.all(),
            "activities": deal.activities.select_related("author"),
            "note_url": f"/negocios/{deal.id}/nota/",
        },
    )


@login_required
@require_POST
def deal_status(request, pk, action):
    deal = get_object_or_404(Deal.objects.select_related("stage"), pk=pk)
    try:
        if action == "ganhar":
            deal.mark_won(actor=request.user)
        elif action == "perder":
            deal.mark_lost(request.POST.get("reason", ""), actor=request.user)
        else:
            deal.reopen(actor=request.user)
    except ValidationError as exc:
        messages.error(request, " ".join(exc.messages))
    return redirect("deal_detail", pk=deal.pk)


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
    activities = Activity.objects.filter(Q(contact=contact) | Q(deal__contact=contact)).select_related("author", "deal")
    return render(
        request,
        "crm/contact_detail.html",
        {
            "contact": contact,
            "deals": contact.deals.select_related("stage"),
            "activities": activities.distinct(),
            "note_url": f"/contatos/{contact.id}/nota/",
        },
    )


@login_required
@require_POST
def add_note(request, kind, pk):
    text = request.POST.get("text", "").strip()
    if kind == "contato":
        contact, deal = get_object_or_404(Contact, pk=pk), None
        back = f"/contatos/{pk}/"
    else:
        deal = get_object_or_404(Deal, pk=pk)
        contact = deal.contact
        back = f"/negocios/{pk}/"
    if text:
        Activity.objects.create(contact=contact, deal=deal, kind=Activity.Kind.NOTE, text=text, author=request.user)
    if request.headers.get("HX-Request"):
        if deal:
            activities = deal.activities.select_related("author")
        else:
            activities = Activity.objects.filter(Q(contact=contact) | Q(deal__contact=contact)).distinct()
        return render(request, "crm/_timeline.html", {"activities": activities})
    return redirect(back)
