"""Status do negócio (aberto/ganho/perdido) e etapas que permitem ganho/perda."""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("crm", "0001_initial")]

    operations = [
        migrations.AddField(
            model_name="stage", name="allows_won", field=models.BooleanField(default=False, verbose_name="permite ganho")
        ),
        migrations.AddField(
            model_name="stage", name="allows_lost", field=models.BooleanField(default=False, verbose_name="permite perda")
        ),
        migrations.AddField(
            model_name="deal",
            name="status",
            field=models.CharField(
                choices=[("open", "em andamento"), ("won", "ganho"), ("lost", "perdido")],
                default="open",
                max_length=4,
                verbose_name="status",
            ),
        ),
        migrations.AddField(
            model_name="deal", name="closed_at", field=models.DateTimeField(blank=True, null=True, verbose_name="fechado em")
        ),
        migrations.AddField(
            model_name="deal",
            name="lost_reason",
            field=models.CharField(blank=True, default="", max_length=255, verbose_name="motivo da perda"),
        ),
    ]
