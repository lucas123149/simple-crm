import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor


def _migrate(target):
    executor = MigrationExecutor(connection)
    executor.loader.build_graph()
    executor.migrate(target)
    return executor.loader.project_state(target).apps


@pytest.mark.django_db(transaction=True)
def test_outcome_stages_become_deal_status():
    apps = _migrate([("crm", "0002_deal_status")])
    Pipeline, Stage, Deal = (apps.get_model("crm", m) for m in ("Pipeline", "Stage", "Deal"))
    p = Pipeline.objects.create(name="Antigo")
    novo = Stage.objects.create(pipeline=p, name="Novo", order=0)
    proposta = Stage.objects.create(pipeline=p, name="Proposta", order=1)
    ganho = Stage.objects.create(pipeline=p, name="Ganho", order=2, outcome="won")
    perdido = Stage.objects.create(pipeline=p, name="Perdido", order=3, outcome="lost")
    Deal.objects.create(title="a", pipeline=p, stage=novo)
    Deal.objects.create(title="g", pipeline=p, stage=ganho)
    Deal.objects.create(title="l", pipeline=p, stage=perdido)

    apps = _migrate([("crm", "0003_outcome_stages_to_status")])
    Stage, Deal = apps.get_model("crm", "Stage"), apps.get_model("crm", "Deal")
    assert list(Stage.objects.filter(pipeline_id=p.id).values_list("name", flat=True)) == ["Novo", "Proposta"]
    assert Stage.objects.get(pk=proposta.pk).allows_won
    assert all(s.allows_lost for s in Stage.objects.filter(pipeline_id=p.id))
    statuses = {d.title: (d.status, d.stage_id, d.closed_at is not None) for d in Deal.objects.all()}
    assert statuses == {"a": ("open", novo.pk, False), "g": ("won", proposta.pk, True), "l": ("lost", proposta.pk, True)}

    executor = MigrationExecutor(connection)
    _migrate(executor.loader.graph.leaf_nodes())
