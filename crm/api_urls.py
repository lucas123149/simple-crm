from django.urls import path
from rest_framework.routers import DefaultRouter

from . import api, api_account, api_email, api_public

router = DefaultRouter()
router.register("contacts", api.ContactViewSet, basename="contact")
router.register("deals", api.DealViewSet, basename="deal")
router.register("pipelines", api.PipelineViewSet, basename="pipeline")
router.register("stages", api.StageViewSet, basename="stage")
router.register("form-fields", api.FormFieldViewSet, basename="formfield")
router.register("tags", api.TagViewSet, basename="tag")
router.register("sources", api.SourceViewSet, basename="source")
router.register("campaigns", api.CampaignViewSet, basename="campaign")
router.register("activities", api.ActivityViewSet, basename="activity")
router.register("webhooks", api.WebhookEndpointViewSet, basename="webhook")
router.register("webhook-deliveries", api.WebhookDeliveryViewSet, basename="webhookdelivery")
router.register("users", api_account.UserViewSet, basename="user")
router.register("me/saved-views", api_account.SavedViewViewSet, basename="saved-view")

urlpatterns = [
    path("config/", api_account.ConfigView.as_view(), name="app-config"),
    path("auth/csrf/", api_account.CsrfView.as_view(), name="auth-csrf"),
    path("auth/login/", api_account.LoginView.as_view(), name="auth-login"),
    path("auth/logout/", api_account.LogoutView.as_view(), name="auth-logout"),
    path("me/", api_account.MeView.as_view(), name="me"),
    path("me/avatar/", api_account.AvatarView.as_view(), name="me-avatar"),
    path("me/email/", api_account.EmailView.as_view(), name="me-email"),
    path("me/password/", api_account.PasswordView.as_view(), name="me-password"),
    path("me/token/", api_account.TokenView.as_view(), name="me-token"),
    path("settings/email/", api_email.EmailSettingsView.as_view(), name="settings-email"),
    path("settings/email/test/", api_email.EmailTestView.as_view(), name="settings-email-test"),
    path("dashboard/", api.DashboardView.as_view(), name="dashboard"),
    path("reports/deals/", api.ReportView.as_view(), name="report-deals"),
    path("public/campaigns/<slug:code>/visit/", api_public.CampaignVisitView.as_view(), name="public-campaign-visit"),
    path("public/leads/", api_public.PublicLeadView.as_view(), name="public-leads"),
    path("inbound/messages/", api.InboundMessageView.as_view(), name="inbound-messages"),
    *router.urls,
]
