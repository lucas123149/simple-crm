"""Ganho/perda deixam de ser etapas e viram status do negócio.

Negócios em etapas de "ganho"/"perdido" recebem o status correspondente e vão para a
última etapa em andamento do funil; depois essas etapas são removidas. A etapa final
passa a permitir ganho e todas as etapas do funil passam a permitir perda.
"""

from django.db import migrations


def outcome_stages_to_status(apps, schema_editor):
    Stage = apps.get_model("crm", "Stage")
    Deal = apps.get_model("crm", "Deal")
    Pipeline = apps.get_model("crm", "Pipeline")
    for pipeline in Pipeline.objects.all():
        stages = list(Stage.objects.filter(pipeline=pipeline).order_by("order", "id"))
        outcome_stages = [s for s in stages if s.outcome]
        open_stages = [s for s in stages if not s.outcome]
        if not outcome_stages:
            continue
        if not open_stages:
            # Funil só com etapas de resultado: mantém as etapas como estão, só sem o resultado.
            open_stages, outcome_stages = outcome_stages, []
        target = open_stages[-1]
        for stage in outcome_stages:
            for deal in Deal.objects.filter(stage=stage):
                deal.status = stage.outcome
                deal.closed_at = deal.updated_at
                deal.stage = target
                deal.save(update_fields=["status", "closed_at", "stage"])
            stage.delete()
        Stage.objects.filter(pk=target.pk).update(allows_won=True)
        Stage.objects.filter(pipeline=pipeline).update(allows_lost=True)




class Migration(migrations.Migration):
    dependencies = [("crm", "0002_deal_status")]

    operations = [migrations.RunPython(outcome_stages_to_status, migrations.RunPython.noop)]
