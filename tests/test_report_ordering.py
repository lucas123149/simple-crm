"""`ordering` em GET /api/v1/reports/deals/ e no CSV de /api/v1/deals/export/."""

import csv
import io
from datetime import datetime, timezone
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from crm.models import Deal
from crm.reports import ORDERING_FIELDS

pytestmark = pytest.mark.django_db
REPORT = "/api/v1/reports/deals/"
EXPORT = "/api/v1/deals/export/"


def at(day):
    return datetime(2026, 11, day, 12, tzinfo=timezone.utc)


ROWS = [  # title, value, recurring_value, created_at, closed_at, status, updated_at
    ("Charlie", "300.00", "10.00", at(3), at(10), "won", at(5)),
    ("Alfa", "100.00", "30.00", at(1), None, "open", at(8)),
    ("Delta", "200.00", "20.00", at(4), at(12), "lost", at(6)),
    ("Bravo", "400.00", "40.00", at(2), None, "open", at(7)),
]
FIELDS = ["title", "value", "recurring_value", "created_at", "closed_at", "status", "updated_at"]


@pytest.fixture
def deals(stages):
    created = []
    for row in ROWS:
        values = dict(zip(FIELDS, row))
        deal = Deal.objects.create(title=values["title"], stage=stages[0])
        Deal.objects.filter(pk=deal.pk).update(**{k: v for k, v in values.items() if k != "title"})
        created.append((deal.pk, values))
    return created


def expected(deals, ordering):
    """Ordem esperada: campo no sentido pedido, desempate pelo id no mesmo sentido, vazios no fim."""
    name, desc = ordering.removeprefix("-"), ordering.startswith("-")

    def key(item):
        pk, values = item
        value = values[name]
        if name in ("value", "recurring_value"):
            value = Decimal(value)
        return (value, pk)

    filled = sorted((d for d in deals if d[1][name] is not None), key=key, reverse=desc)
    return [v["title"] for _, v in filled] + [v["title"] for pk, v in sorted(
        (d for d in deals if d[1][name] is None), key=lambda d: d[0], reverse=desc)]


@pytest.fixture
def api(supervisor):
    client = APIClient()
    client.force_login(supervisor)
    return client


def report_titles(api, query=""):
    resp = api.get(REPORT + query)
    assert resp.status_code == 200, resp.content
    return [d["title"] for d in resp.json()["results"]]


def csv_titles(api, query=""):
    resp = api.get(EXPORT + query)
    assert resp.status_code == 200, resp.content
    rows = list(csv.reader(io.StringIO(resp.content.decode("utf-8-sig")), delimiter=";"))
    return [r[1] for r in rows[1:]]


def test_fields_list_matches_the_contract():
    assert ORDERING_FIELDS == FIELDS


@pytest.mark.parametrize("ordering", [*FIELDS, *(f"-{f}" for f in FIELDS)])
def test_each_field_both_directions_in_report_and_csv(api, deals, ordering):
    want = expected(deals, ordering)
    assert report_titles(api, f"?ordering={ordering}") == want
    assert csv_titles(api, f"?ordering={ordering}") == want


def test_title_descending_explicit(api, deals):
    assert report_titles(api, "?ordering=-title") == ["Delta", "Charlie", "Bravo", "Alfa"]
    assert csv_titles(api, "?ordering=-title") == ["Delta", "Charlie", "Bravo", "Alfa"]


def test_open_deals_go_last_when_ordering_by_closed_at(api, deals):
    assert report_titles(api, "?ordering=closed_at")[-2:] == ["Alfa", "Bravo"]
    assert report_titles(api, "?ordering=-closed_at")[:2] == ["Delta", "Charlie"]


@pytest.mark.parametrize("query", ["", "?ordering=", "?ordering=%20"])
def test_default_is_newest_created_first(api, deals, query):
    assert report_titles(api, query) == ["Delta", "Charlie", "Bravo", "Alfa"]
    assert csv_titles(api, query) == ["Delta", "Charlie", "Bravo", "Alfa"]


def test_ordering_combines_with_filters_and_totals(api, deals):
    resp = api.get(REPORT + "?status=open&ordering=-value").json()
    assert [d["title"] for d in resp["results"]] == ["Bravo", "Alfa"]
    assert resp["totals"] == {"value": "500.00", "recurring_value": "70.00"}


@pytest.mark.parametrize(
    ("lang", "text"),
    [
        ("pt-BR", "Ordenação inválida: “pipeline”. Use um destes campos"),
        ("en", "Invalid ordering: “pipeline”. Use one of these fields"),
        ("es", "Orden no válido: “pipeline”. Usa uno de estos campos"),
    ],
)
@pytest.mark.parametrize("url", [REPORT, EXPORT])
def test_invalid_field_is_400_translated(api, deals, lang, text, url):
    resp = api.get(url + "?ordering=pipeline", HTTP_ACCEPT_LANGUAGE=lang)
    assert resp.status_code == 400
    message = resp.json()["ordering"][0]
    assert message.startswith(text)
    assert "title, value, recurring_value, created_at, closed_at, status, updated_at" in message


@pytest.mark.parametrize("bad", ["--title", "-", "title,value", "id", "TITLE"])
def test_other_invalid_values(api, deals, bad):
    assert api.get(REPORT, {"ordering": bad}).status_code == 400
