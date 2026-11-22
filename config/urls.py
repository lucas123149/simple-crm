from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.generic import RedirectView
from django.views.static import serve
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView


def media(request, path):
    return serve(request, path, document_root=settings.MEDIA_ROOT)


urlpatterns = [
    path("admin/", admin.site.urls),
    path("contas/", include("django.contrib.auth.urls")),
    path("api/v1/", include("crm.api_urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="api-docs"),
    # Fotos de perfil: servidas pelo próprio Django (volume pequeno). Atrás de um proxy,
    # dá para servir /media/ direto do volume.
    re_path(r"^media/(?P<path>.*)$", media),
    # As telas são do front React; a raiz só leva até ele.
    path("", RedirectView.as_view(url=settings.FRONTEND_URL, permanent=False)),
]
