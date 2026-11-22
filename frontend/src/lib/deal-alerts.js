// Alertas discretos do card do kanban. Funções puras (deal-alerts.test.js).

/** Do mais ao menos grave: é a ordem em que aparecem (só os 2 primeiros ganham ícone). */
export const ALERT_ORDER = ["duplicate", "stale", "noContact", "zeroValue"];
export const MAX_ICONS = 2;
const DAY = 86_400_000;

/** Dias inteiros desde `updated_at` (nunca negativo); null se a data for inválida. */
export function daysSince(iso, now = Date.now()) {
  const time = new Date(iso).getTime();
  return Number.isFinite(time) ? Math.max(0, Math.floor((now - time) / DAY)) : null;
}

/**
 * Alertas de um negócio em andamento: contato duplicado, parado (mais de `staleDays` dias sem mexer),
 * sem contato e valor zero. Devolve `[{ key, days? }]` já na ordem de gravidade.
 */
export function dealAlerts(deal, { staleDays, now = Date.now() }) {
  const found = [];
  if (deal.duplicate_contact) found.push({ key: "duplicate" });
  const days = daysSince(deal.updated_at, now);
  if (days !== null && days > staleDays) found.push({ key: "stale", days });
  if (!deal.contact) found.push({ key: "noContact" });
  if (Number(deal.value) === 0) found.push({ key: "zeroValue" });
  return found.sort((a, b) => ALERT_ORDER.indexOf(a.key) - ALERT_ORDER.indexOf(b.key));
}

/** Separa o que vira ícone do que vira "+N". */
export function splitAlerts(alerts, max = MAX_ICONS) {
  return alerts.length > max ? { shown: alerts.slice(0, max), hidden: alerts.slice(max) } : { shown: alerts, hidden: [] };
}