// Filtros do relatório: ficam na URL (?status=won&pipeline=1...). Funções puras, testadas em reports.test.js.
export const FILTER_KEYS = ["status", "pipeline", "stage", "tag", "source", "date_field", "date_from", "date_to", "campaign", "team"];
export const STATUSES = ["open", "won", "lost"];
export const DATE_FIELDS = ["created", "closed"];
export const PAGE_SIZES = [25, 50, 100];
export const DEFAULT_PAGE_SIZE = 50;
/** Campos aceitos em `ordering` pela API (um por vez; "-" na frente = decrescente). */
export const ORDER_FIELDS = ["title", "value", "recurring_value", "created_at", "closed_at", "status", "updated_at"];
/** Sem `ordering` a API ordena assim (o `-updated_at` é só do kanban). */
export const DEFAULT_ORDERING = "-created_at";
export const PERIODS = ["thisMonth", "lastMonth", "last7", "last30", "thisYear"];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const positiveInt = (v) => (/^\d+$/.test(v ?? "") && Number(v) > 0 ? String(Number(v)) : "");

/** Lê e saneia os parâmetros da URL (valor inválido vira vazio). */
export function parseReport(params) {
  const get = (k) => params.get(k) ?? "";
  const status = get("status");
  const dateField = get("date_field");
  const filters = {
    status: STATUSES.includes(status) ? status : "",
    pipeline: positiveInt(get("pipeline")),
    stage: positiveInt(get("stage")),
    tag: get("tag").trim(),
    source: get("source").trim(),
    date_field: DATE_FIELDS.includes(dateField) ? dateField : "",
    date_from: DATE.test(get("date_from")) ? get("date_from") : "",
    date_to: DATE.test(get("date_to")) ? get("date_to") : "",
    campaign: get("campaign").trim(),
    team: positiveInt(get("team")),
  };
  if (!filters.pipeline) filters.stage = ""; // etapa só existe dentro de um funil
  const rawOrdering = get("ordering");
  const ordering = ORDER_FIELDS.includes(rawOrdering.replace(/^-/, "")) ? rawOrdering : "";
  const size = Number(get("page_size"));
  return { filters, ordering, page: Number(positiveInt(get("page"))) || 1, pageSize: PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE };
}

/** Querystring para a API (e para o link de exportação): só o que tem valor. */
export function filterQuery(filters, extra = {}) {
  const q = new URLSearchParams();
  for (const key of FILTER_KEYS) if (filters[key]) q.set(key, filters[key]);
  for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== "") q.set(k, String(v));
  return q.toString();
}

/** `ordering` só entra na URL/API quando foge do padrão (-created_at). */
export const orderingParam = (ordering) => (ordering && ordering !== DEFAULT_ORDERING ? ordering : "");

export const reportQuery = (filters, page, pageSize, ordering = "") =>
  filterQuery(filters, { ordering: orderingParam(ordering), page: page > 1 ? page : "", page_size: pageSize === DEFAULT_PAGE_SIZE ? "" : pageSize });

/** Link normal para o CSV, com os mesmos filtros e a mesma ordem (sem paginação). */
export function exportUrl(filters, ordering = "", ids = "") {
  const q = filterQuery(filters, { ordering: orderingParam(ordering), ids });
  return `/api/v1/deals/export/${q ? `?${q}` : ""}`;
}

export const countActive = (filters) => FILTER_KEYS.filter((k) => k !== "date_field" && filters[k]).length;

const pad = (n) => String(n).padStart(2, "0");
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Intervalo (inclusive, no fuso local) de cada atalho de período. */
export function periodRange(period, today = new Date()) {
  const y = today.getFullYear();
  const m = today.getMonth();
  const shift = (days) => new Date(y, m, today.getDate() + days);
  switch (period) {
    case "thisMonth":
      return { date_from: isoDate(new Date(y, m, 1)), date_to: isoDate(new Date(y, m + 1, 0)) };
    case "lastMonth":
      return { date_from: isoDate(new Date(y, m - 1, 1)), date_to: isoDate(new Date(y, m, 0)) };
    case "last7":
      return { date_from: isoDate(shift(-6)), date_to: isoDate(today) };
    case "last30":
      return { date_from: isoDate(shift(-29)), date_to: isoDate(today) };
    case "thisYear":
      return { date_from: `${y}-01-01`, date_to: `${y}-12-31` };
    default:
      return { date_from: "", date_to: "" };
  }
}

/** Qual atalho corresponde ao período atual (ou null, se for um intervalo livre). */
export const activePeriod = (filters, today = new Date()) =>
  PERIODS.find((p) => {
    const r = periodRange(p, today);
    return r.date_from === filters.date_from && r.date_to === filters.date_to;
  }) ?? null;
