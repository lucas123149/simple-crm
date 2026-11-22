// Filtros salvos (/me/saved-views/): a "query" é a querystring dos filtros. Funções puras (saved-views.test.js).

export const MAX_NAME = 60;

/** Querystring canônica: sem "?", sem valores vazios, parâmetros em ordem alfabética. */
export function normalizeQuery(query) {
  const params = new URLSearchParams(String(query ?? "").replace(/^\?/, ""));
  const pairs = [...params.entries()].filter(([, v]) => v !== "").sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return new URLSearchParams(pairs).toString();
}

export const sameQuery = (a, b) => normalizeQuery(a) === normalizeQuery(b);

/** Quadro: funil + tag + busca (o funil faz parte da vista, para abrir o quadro certo). */
export function boardQuery({ pipeline, tag, search }) {
  return normalizeQuery(new URLSearchParams({ pipeline: String(pipeline ?? ""), tag: tag ?? "", search: (search ?? "").trim() }).toString());
}

export function parseBoardQuery(query) {
  const p = new URLSearchParams(String(query ?? "").replace(/^\?/, ""));
  return { pipeline: /^\d+$/.test(p.get("pipeline") ?? "") ? p.get("pipeline") : "", tag: p.get("tag") ?? "", search: p.get("search") ?? "" };
}

/** A vista cuja query é igual à tela agora (ou undefined). */
export const activeView = (views, query) => views.find((v) => sameQuery(v.query, query));

/** Só dá para salvar quando há filtro de verdade e ainda não existe uma vista igual. */
export const canSaveView = ({ hasFilters, query, views }) => hasFilters && !activeView(views, query);

/** Nova ordem (ids) ao mover `id` uma casa para cima (-1) ou para baixo (+1); sem mudança se estiver na ponta. */
export function moveId(views, id, delta) {
  const ids = views.map((v) => v.id);
  const from = ids.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  ids.splice(to, 0, ids.splice(from, 1)[0]);
  return ids;
}

/** PATCHes de `position` só para quem mudou de lugar. */
export function positionPatches(views, orderedIds) {
  const current = new Map(views.map((v) => [v.id, v.position]));
  return orderedIds.map((id, position) => ({ id, position })).filter((p) => current.get(p.id) !== p.position);
}

/** Aplica a ordem em uma lista de vistas (para a atualização otimista). */
export const applyViewOrder = (views, orderedIds) => orderedIds.map((id, position) => ({ ...views.find((v) => v.id === id), position }));

export const cleanName = (raw) => String(raw ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_NAME);