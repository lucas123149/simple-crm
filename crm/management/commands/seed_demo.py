from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction

from crm.models import Activity, Contact, Deal, Pipeline, Stage, Tag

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

DEALS = [
    ("Plano empresarial - Padaria Exemplo", 0, "Novo", "349.90", ["quente"]),
    ("Upgrade de plano - Bruno", 1, "Contato", "99.90", ["whatsapp"]),
    ("Link dedicado - Oficina Demo", 2, "Proposta", "1200.00", ["indicação"]),
    ("Instalação - Mercado Fictício", 3, "Proposta", "150.00", []),
]


class Command(BaseCommand):
    help = "Cria um funil padrão e dados de exemplo fictícios (idempotente)."

    @transaction.atomic
    def handle(self, *args, **options):
        pipeline, created = Pipeline.objects.get_or_create(name="Vendas")
        if not created:
            self.stdout.write("Funil 'Vendas' já existe; nada a fazer.")
            return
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

        for title, contact_idx, stage_name, value, tag_names in DEALS:
            deal = Deal.objects.create(
                title=title, contact=contacts[contact_idx], stage=stages[stage_name], value=Decimal(value)
            )
            deal.tags.add(*[tags[t] for t in tag_names])
            Activity.objects.create(deal=deal, contact=deal.contact, text="Negócio criado pelo seed_demo.")
        Deal.objects.get(title="Instalação - Mercado Fictício").mark_won()

        self.stdout.write(self.style.SUCCESS(f"Funil 'Vendas' criado com {len(DEALS)} negócios de exemplo."))
