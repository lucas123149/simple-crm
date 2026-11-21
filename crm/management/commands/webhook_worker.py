import logging
import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections

from crm.webhooks import process_due

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Envia os webhooks pendentes da fila (com retry e backoff). Rode como serviço separado."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true", help="Processa o que estiver vencido e sai.")
        parser.add_argument("--interval", type=float, default=2.0, help="Segundos entre verificações (padrão 2).")

    def handle(self, *args, once=False, interval=2.0, **options):
        if once:
            self.stdout.write(f"{process_due(limit=10_000)} entrega(s) processada(s).")
            return
        self.stdout.write("Worker de webhooks iniciado.")
        while True:
            try:
                close_old_connections()
                process_due()
            except Exception:  # banco indisponível, migração pendente etc.: tenta de novo no próximo ciclo
                logger.exception("erro no worker de webhooks")
            time.sleep(interval)
