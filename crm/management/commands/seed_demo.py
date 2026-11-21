from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction

from crm.models import Activity, Contact, Deal, FormField, Pipeline, Source, Stage, Tag

# (nome, cor, permite ganho, permite perda)
STAGES = [
    ("Novo", "#94a3b8", False, True),
    ("Contato", "#3b82f6", False, True),
    ("Proposta", "#f59e0b", True, True),
]

TAGS = [("quente", "#ef4444"), ("indicação", "#8b5cf6"), ("whatsapp", "#16a34a")]

# Dados 100% fictícios.
CONTACTS = [
    ("Ana Exemplo", "+5511900000001", "ana@exemplo.com", "Padaria Exemplo", ["quente"]),
    ("Bruno Teste", "+5511900000002", "bruno@exemplo.com", "", ["whatsapp"]),
    ("Carla Demo", "+5511900000003", "carla@exemplo.com", "Oficina Demo", ["indicação"]),
    ("Diego Fictício", "+5511900000004", "", "Mercado Fictício", []),
]

SOURCES = ["Instagram", "Indicação", "Site"]

# Formulário do funil. Pelo menos um campo é obrigatório, para testar o bloqueio
# ao salvar/mover/ganhar sem preencher.
REQUIRED_FIELD = {"label": "Cidade da instalação", "type": FormField.Type.TEXT, "required": True}
FORM_FIELDS = [
    REQUIRED_FIELD,
    {"label": "Plano de interesse", "type": FormField.Type.SELECT, "required": False,
     "options": "100 mega\n300 mega\n500 mega"},
]

# (título, contato, etapa, valor da venda, valor recorrente, origem, tags)
DEALS = [
    ("Plano empresarial - Padaria Exemplo", 0, "Novo", "0", "349.90", "Instagram", ["quente"]),
    ("Upgrade de plano - Bruno", 1, "Contato", "0", "99.90", "Site", ["whatsapp"]),
    ("Link dedicado - Oficina Demo", 2, "Proposta", "1200.00", "890.00", "Indicação", ["indicação"]),
    ("Instalação - Mercado Fictício", 3, "Proposta", "150.00", "0", "Indicação", []),
]


class Command(BaseCommand):
    help = (
        "Cria o funil 'Vendas' com dados de exemplo fictícios. Idempotente: se o funil já existir, "
        "só adiciona um campo obrigatório ao formulário quando não houver nenhum (não mexe em negócios)."
    )

    @transaction.atomic
    def handle(self, *args, **options):
        pipeline, created = Pipeline.objects.get_or_create(name="Vendas")
        if not created:
            self.ensure_required_field(pipeline)
            return
        for order, field in enumerate(FORM_FIELDS):
            FormField.objects.create(pipeline=pipeline, order=order, **field)
        stages = {}
        for order, (name, color, allows_won, allows_lost) in enumerate(STAGES):
            stages[name] = Stage.objects.create(
                pipeline=pipeline, name=name, order=order, color=color, allows_won=allows_won, allows_lost=allows_lost
            )
        tags = {name: Tag.objects.get_or_create(name=name, defaults={"color": color})[0] for name, color in TAGS}

        contacts = []
        for name, phone, email, company, tag_names in CONTACTS:
            contact, _ = Contact.objects.get_or_create(
                phone=phone, defaults={"name": name, "email": email, "company": company}
            )
            contact.tags.add(*[tags[t] for t in tag_names])
            contacts.append(contact)

        sources = {name: Source.objects.get_or_create(name=name)[0] for name in SOURCES}

        for title, contact_idx, stage_name, value, recurring, source, tag_names in DEALS:
            contact = contacts[contact_idx]
            deal = Deal.objects.create(
                title=title,
                contact=contact,
                stage=stages[stage_name],
                value=Decimal(value),
                recurring_value=Decimal(recurring),
                source=sources[source],
                phone=contact.phone,
                email=contact.email,
                form_data={"cidade_da_instalacao": "São Paulo"},
            )
            deal.tags.add(*[tags[t] for t in tag_names])
            Activity.objects.create(deal=deal, contact=deal.contact, text="Negócio criado pelo seed_demo.")
        Deal.objects.get(title="Instalação - Mercado Fictício").mark_won()

        self.stdout.write(self.style.SUCCESS(f"Funil 'Vendas' criado com {len(DEALS)} negócios de exemplo."))

    def ensure_required_field(self, pipeline):
        """Só ADICIONA o campo obrigatório de exemplo se o funil não tiver nenhum obrigatório."""
        if pipeline.form_fields.filter(required=True).exists():
            self.stdout.write("Funil 'Vendas' já existe e já tem campo obrigatório; nada a fazer.")
            return
        field = FormField(pipeline=pipeline, **REQUIRED_FIELD)
        if pipeline.form_fields.filter(label=field.label).exists():
            self.stdout.write(f"Já existe o campo '{field.label}' (opcional); nada foi alterado.")
            return
        field.order = (pipeline.form_fields.order_by("-order").values_list("order", flat=True).first() or 0) + 1
        field.save()
        self.stdout.write(self.style.SUCCESS(
            f"Campo obrigatório '{field.label}' (chave {field.key}) adicionado ao funil 'Vendas'. "
            "Negócios existentes não foram alterados."
        ))
