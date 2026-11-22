// Painel (/dashboard): estado na URL, comparação com o período anterior e links para o relatório.
// Funções puras, testadas em dashboard.test.js. O contrato é o de GET /dashboard/.
import { isoDate, periodRange } from "@/lib/reports.js";

export const DASH_PERIODS = ["last7", "last30", "last90", "thisMonth", "lastMonth"];
export const METRICS = ["new_deals", "won_deals", "won_value"];
export const DEFAULT_DASH_PERIOD = "last30";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const positiveInt = (v) => (/^\d+$/.test(v ?? "") && Number(v) > 0 ? String(Number(v)) : "");

const addDays = (iso, days) => {
  const [y, m, d] = iso.split("-").map(Number);
  return isoDate(new Date(y, m - 1, d + days));
};

/** Lê a URL do painel. Sem datas = últimos 30 dias (o mesmo padrão da API, só que explícito). */
export function parseDashboard(params, today = new Date()) {
  const get = (k) => params.get(k) ?? "";
  let from = DATE.test(get("date_from")) ? get("date_from") : "";
  let to = DATE.test(get("date_to")) ? get("date_to") : "";
  if (!from && !to) ({ date_from: from, date_to: to } = periodRange(DEFAULT_DASH_PERIOD, today));
  else if (!to) to = isoDate(today);
  else if (!from) from = addDays(to, -29);
  if (from > to) [from, to] = [to, from];
  const metric = get("metric");
  return { date_from: from, date_to: to, pipeline: positiveInt(get("pipeline")), team: positiveInt(get("team")), metric: METRICS.includes(metric) ? metric : METRICS[0] };
}

/** Atalho de período (inclui "últimos 90 dias", que o relatório não tem). */
export function dashRange(period, today = new Date()) {
  return period === "last90" ? { date_from: addDays(isoDate(today), -89), date_to: isoDate(today) } : periodRange(period, today);
}

export const activeDashPeriod = (state, today = new Date()) =>
  DASH_PERIODS.find((p) => {
    const r = dashRange(p, today);
    return r.date_from === state.date_from && r.date_to === state.date_to;
  }) ?? null;

/** Querystring da API (`from`/`to`). */
export function dashboardQuery(state) {
  const q = new URLSearchParams({ from: state.date_from, to: state.date_to });
  if (state.pipeline) q.set("pipeline", state.pipeline);
  if (state.team) q.set("team", state.team);
  return q.toString();
}

/** Querystring da URL do painel (só o que foge do padrão). */
export function dashboardUrlQuery(state, today = new Date()) {
  const q = new URLSearchParams();
  if (activeDashPeriod(state, today) !== DEFAULT_DASH_PERIOD) {
    q.set("date_from", state.date_from);
    q.set("date_to", state.date_to);
  }
  if (state.pipeline) q.set("pipeline", state.pipeline);
  if (state.team) q.set("team", state.team);
  if (state.metric !== METRICS[0]) q.set("metric", state.metric);
  return q.toString();
}

/** Variação percentual contra o período anterior; sem base (anterior = 0) não há percentual. */
export function delta(current, previous) {
  const cur = Number(current);
  const prev = Number(previous);
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev === 0) return null;
  return ((cur - prev) / Math.abs(prev)) * 100;
}

/** "up" | "down" | "flat" | null (sem base). Arredonda como será exibido, para "0%" não parecer alta. */
export function deltaDirection(pct) {
  if (pct === null) return null;
  const shown = Math.round(pct * 10) / 10;
  return shown > 0 ? "up" : shown < 0 ? "down" : "flat";
}

/** Série de um KPI para o sparkline (a API só traz série de novos, ganhos e valor ganho). */
export const SERIES_KEY = { new_deals: "new_deals", won_deals: "won_deals", won_value: "won_value" };

/** Junta a série atual e a anterior pelo índice, para o gráfico de áreas. */
export function mergeSeries(series = [], previous = [], metric) {
  return series.map((point, i) => ({
    date: point.date,
    previousDate: previous[i]?.date ?? null,
    current: Number(point[metric]),
    previous: previous[i] ? Number(previous[i][metric]) : null,
  }));
}

/** Largura (0–1) da barra de cada linha, proporcional ao maior valor ganho. */
export function barShare(rows) {
  const max = Math.max(0, ...rows.map((r) => Number(r.won_value)));
  return rows.map((r) => (max > 0 ? Number(r.won_value) / max : 0));
}

/**
 * Link do relatório já filtrado para uma linha do ranking (ganhos fechados no período).
 * O relatório não tem filtro por responsável: para vendedor o link usa `team=<id>`
 * (os negócios dele e dos subordinados diretos). Linha sem id ("Sem origem") não tem link.
 */
export function rankingHref(kind, row, state) {
  if (row.id === null && kind !== "campaign") return null;
  const q = new URLSearchParams({ status: "won", date_field: "closed", date_from: state.date_from, date_to: state.date_to });
  if (state.pipeline) q.set("pipeline", state.pipeline);
  if (state.team) q.set("team", state.team);
  if (kind === "owner") q.set("team", String(row.id));
  if (kind === "source") q.set("source", String(row.id));
  if (kind === "campaign") q.set("campaign", row.code);
  return `/relatorios?${q}`;
}