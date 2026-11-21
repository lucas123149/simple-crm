from django.urls import path
from django.views.generic import RedirectView

from . import config_views, views

urlpatterns = [
    path("", RedirectView.as_view(pattern_name="board", permanent=False)),
    path("funil/", views.board, name="board"),
    path("funil/mover/", views.deal_move, name="deal_move"),
    path("negocios/novo/", views.deal_new, name="deal_new"),
    path("negocios/<int:pk>/editar/", views.deal_edit, name="deal_edit"),
    path("negocios/<int:pk>/", views.deal_detail, name="deal_detail"),
    path("negocios/<int:pk>/ganhar/", views.deal_status, {"action": "ganhar"}, name="deal_win"),
    path("negocios/<int:pk>/perder/", views.deal_status, {"action": "perder"}, name="deal_lose"),
    path("negocios/<int:pk>/reabrir/", views.deal_status, {"action": "reabrir"}, name="deal_reopen"),
    path("relatorios/", views.report, name="report"),
    path("relatorios/csv/", views.report_csv, name="report_csv"),
    path("contatos/", views.contact_list, name="contact_list"),
    path("contatos/<int:pk>/", views.contact_detail, name="contact_detail"),
    path("config/", config_views.config_index, name="config"),
    path("config/funis/novo/", config_views.pipeline_create, name="pipeline_create"),
    path("config/funis/<int:pk>/", config_views.pipeline_edit, name="pipeline_edit"),
    path("config/funis/<int:pk>/excluir/", config_views.pipeline_delete, name="pipeline_delete"),
    path("config/etapas/<int:pk>/", config_views.stage_edit, name="stage_edit"),
    path("config/etapas/<int:pk>/excluir/", config_views.stage_delete, name="stage_delete"),
    path("config/etapas/<int:pk>/mover/", config_views.stage_move, name="stage_move"),
    path("config/campos/<int:pk>/", config_views.field_edit, name="field_edit"),
    path("config/campos/<int:pk>/excluir/", config_views.field_delete, name="field_delete"),
    path("config/campos/<int:pk>/mover/", config_views.field_move, name="field_move"),
    path("config/webhooks/", config_views.webhook_list, name="webhook_list"),
    path("config/webhooks/<int:pk>/", config_views.webhook_edit, name="webhook_edit"),
    path("config/webhooks/<int:pk>/excluir/", config_views.webhook_delete, name="webhook_delete"),
    path("config/webhooks/entregas/<int:pk>/reenviar/", config_views.delivery_resend, name="delivery_resend"),
    path("config/<str:kind>/", config_views.simple_list, name="simple_list"),
    path("config/<str:kind>/<int:pk>/", config_views.simple_edit, name="simple_edit"),
    path("config/<str:kind>/<int:pk>/excluir/", config_views.simple_delete, name="simple_delete"),
    path("contatos/<int:pk>/nota/", views.add_note, {"kind": "contato"}, name="contact_note"),
    path("negocios/<int:pk>/nota/", views.add_note, {"kind": "negocio"}, name="deal_note"),
]
