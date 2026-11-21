from django.urls import path
from django.views.generic import RedirectView

from . import views

urlpatterns = [
    path("", RedirectView.as_view(pattern_name="board", permanent=False)),
    path("funil/", views.board, name="board"),
    path("funil/mover/", views.deal_move, name="deal_move"),
    path("funil/novo/", views.deal_create, name="deal_create"),
    path("negocios/<int:pk>/", views.deal_detail, name="deal_detail"),
    path("negocios/<int:pk>/ganhar/", views.deal_status, {"action": "ganhar"}, name="deal_win"),
    path("negocios/<int:pk>/perder/", views.deal_status, {"action": "perder"}, name="deal_lose"),
    path("negocios/<int:pk>/reabrir/", views.deal_status, {"action": "reabrir"}, name="deal_reopen"),
    path("contatos/", views.contact_list, name="contact_list"),
    path("contatos/<int:pk>/", views.contact_detail, name="contact_detail"),
    path("contatos/<int:pk>/nota/", views.add_note, {"kind": "contato"}, name="contact_note"),
    path("negocios/<int:pk>/nota/", views.add_note, {"kind": "negocio"}, name="deal_note"),
]
