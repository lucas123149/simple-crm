import csv
import io

import pytest
from django.contrib.auth.models import Group

from crm.models import Contact, Deal, FormField, Source, Tag

pytestmark = pytest.mark.django_db


def read_csv(resp):
    body = b"".join(resp.streaming_content) if resp.streaming else resp.content
    assert body.startswith("\ufeff".encode())
    return list(csv.reader(io.StringIO(body.decode("utf-8-sig")), delimiter=";"))


@pytest.fixture
def data(stages):
    insta, site = Source.objects.create(name="Instagram"), Source.objects.create(name="Site")
    quente, frio = Tag.objects.create(name="quente"), Tag.objects.create(name="frio")
    FormField.objects.create(pipeline=stages[0].pipeline, label="Plano", type="text", required=False)
    FormField.objects.create(pipeline=stages[0].pipeline, label="Fidelidade", type="bool", required=False)
    contact = Contact.objects.create(name="Maria", company="ACME")
    a = Deal.objects.create(
        title="A", stage=stages[0], source=insta, value="100.50", recurring_value="99.90", contact=contact,
        phone="+5511900000001", form_data={"plano": "500 mega", "fidelidade": True},
    )
    a.tags.add(quente)
    b = Deal.objects.create(title="B", stage=stages[3], source=insta)
    b.tags.add(quente, frio)
    b.mark_won()
    c = Deal.objects.create(title="C", stage=stages[1], source=site)
    c.tags.add(frio)
    c.mark_lost("sem orçamento")
    return {"insta": insta, "site": site}


def test_report_page_filters(client, supervisor, data):
    client.force_login(supervisor)
    page = client.get("/relatorios/").content.decode()
    assert all(t in page for t in (">A<", ">B<", ">C<"))
    page = client.get("/relatorios/?status=won").content.decode()
    assert ">B<" in page and ">A<" not in page and ">C<" not in page
    page = client.get(f"/relatorios/?tag=quente&source={data['insta'].id}&status=open").content.decode()
    assert ">A<" in page and ">B<" not in page


def test_csv_export_with_filters(client, supervisor, data):
    client.force_login(supervisor)
    resp = client.get(f"/relatorios/csv/?tag=quente&source={data['insta'].id}")
    assert resp.status_code == 200 and resp["Content-Type"].startswith("text/csv")
    assert "attachment" in resp["Content-Disposition"]
    rows = read_csv(resp)
    header = rows[0]
    assert header[:5] == ["ID", "Título", "Funil", "Etapa", "Status"]
    assert "Motivo da perda" in header and header[-2:] == ["Plano", "Fidelidade"]
    by_title = {r[1]: dict(zip(header, r)) for r in rows[1:]}
    assert set(by_title) == {"A", "B"}
    a = by_title["A"]
    assert a["Origem"] == "Instagram" and a["Tags"] == "quente" and a["Valor da venda"] == "100,50"
    assert a["Valor recorrente (mensal)"] == "99,90" and a["Plano"] == "500 mega" and a["Fidelidade"] == "Sim"
    assert a["Empresa"] == "ACME" and a["Status"] == "em andamento"
    assert by_title["B"]["Status"] == "ganho" and by_title["B"]["Fechado em"]

    lost = read_csv(client.get("/relatorios/csv/?status=lost"))
    assert len(lost) == 2 and dict(zip(lost[0], lost[1]))["Motivo da perda"] == "sem orçamento"
    assert len(read_csv(client.get("/relatorios/csv/?date_from=2000-01-01&date_to=2000-01-02"))) == 1


def test_api_export(api, user, data):
    assert api.get("/api/v1/deals/export/").status_code == 403  # desenvolvedor sem supervisor
    user.groups.add(Group.objects.get(name="Supervisores"))
    resp = api.get("/api/v1/deals/export/?source=Site")
    rows = read_csv(resp)
    assert [r[1] for r in rows[1:]] == ["C"]


def test_report_requires_login(client):
    assert client.get("/relatorios/csv/").status_code == 302
