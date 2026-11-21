"""seed_demo: funil de demo com campo obrigatório; rodar de novo não mexe em negócios."""

import pytest
from django.core.management import call_command

from crm.models import Deal, FormField, Pipeline, Stage

pytestmark = pytest.mark.django_db


def test_seed_demo_has_required_field_and_resseed_only_adds_it():
    call_command("seed_demo")
    pipeline = Pipeline.objects.get(name="Vendas")
    assert pipeline.form_fields.filter(required=True, key="cidade_da_instalacao").exists()
    assert Deal.objects.filter(status="won").count() == 1

    # banco antigo: funil sem campo obrigatório e com negócios sem resposta
    FormField.objects.filter(required=True).delete()
    deal = Deal.objects.create(title="[teste-ui] antigo", stage=Stage.objects.filter(pipeline=pipeline).first())
    before = list(Deal.objects.order_by("id").values())
    call_command("seed_demo")
    call_command("seed_demo")  # idempotente
    assert pipeline.form_fields.filter(required=True).count() == 1
    assert list(Deal.objects.order_by("id").values()) == before
    deal.refresh_from_db()
    assert deal.form_data == {}
