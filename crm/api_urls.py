from django.urls import path
from rest_framework.routers import DefaultRouter

from . import api

router = DefaultRouter()
router.register("contacts", api.ContactViewSet, basename="contact")
router.register("deals", api.DealViewSet, basename="deal")
router.register("pipelines", api.PipelineViewSet, basename="pipeline")
router.register("stages", api.StageViewSet, basename="stage")
router.register("tags", api.TagViewSet, basename="tag")
router.register("sources", api.SourceViewSet, basename="source")
router.register("activities", api.ActivityViewSet, basename="activity")

urlpatterns = [
    path("inbound/messages/", api.InboundMessageView.as_view(), name="inbound-messages"),
    *router.urls,
]
