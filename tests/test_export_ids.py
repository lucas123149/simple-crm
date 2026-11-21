"""ids=1,2,3 no /deals/export/, junto com filtros e ordering."""

import csv
import io

import pytest
from rest_framework.test import APIClient

from crm.models import Deal

pytestmark = pytest.mark.django_db


@pytest.fixture
def api(supervisor):
    client = APIClient()
    client.force_login(supervisor)
    return client


def titles(resp):
    assert resp.status_code == 200, resp.content
    rows = list(csv.reader(io.StringIO(resp.content.decode("utf-8-sig")), delimiter=";"))
    return [r[1] for r in rows[1:]]


def test_only_selected_ids_with_filters_and_ordering(api, stages):
    a, b, c = (Deal.objects.create(title=t, stage=stages[0], value=v) for t, v in [("A", 1), ("B", 3), ("C", 2)])
    Deal.objects.filter(pk=c.pk).update(status="won")
    assert titles(api.get(f"/api/v1/deals/export/?ids={a.id},{b.id},{c.id}&ordering=-value")) == ["B", "C", "A"]
    assert titles(api.get(f"/api/v1/deals/export/?ids={a.id}, {c.id}&ordering=title")) == ["A", "C"]
    assert titles(api.get(f"/api/v1/deals/export/?ids={a.id},{c.id}&status=won")) == ["C"]
    assert titles(api.get("/api/v1/deals/export/?ids=99999")) == []
    assert len(titles(api.get("/api/v1/deals/export/?ids="))) == 3  # vazio = sem seleção


@pytest.mark.parametrize("lang,msg", [("pt-BR", "Use IDs numéricos separados por vírgula, ex.: 1,2,3."),
                                      ("en", "Use numeric IDs separated by commas, e.g. 1,2,3."),
                                      ("es", "Usa IDs numéricos separados por comas, p. ej.: 1,2,3.")])
@pytest.mark.parametrize("bad", ["1,a", "1,,2", "-1", "1;2"])
def test_invalid_ids_translated(api, lang, msg, bad):
    resp = api.get("/api/v1/deals/export/", {"ids": bad}, HTTP_ACCEPT_LANGUAGE=lang)
    assert resp.status_code == 400 and resp.json() == {"ids": [msg]}
