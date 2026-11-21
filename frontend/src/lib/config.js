// Regras puras das Configurações: paleta, cores, ordem e filtros. Sem tela, fácil de testar.

export const PALETTE = ["#64748b", "#2563eb", "#7c3aed", "#db2777", "#dc2626", "#ea580c", "#ca8a04", "#16a34a", "#0d9488", "#0891b2"];
export const DEFAULT_COLOR = PALETTE[0];

export const WEBHOOK_EVENTS = ["contact.created", "deal.created", "deal.stage_changed", "deal.won", "deal.lost", "tag.added"];
export const eventKey = (event) => event.replace(".", "_"); // chave de tradução (o "." separa níveis)

/** "abc", "#ABC" ou "aabbcc" -> "#aabbcc"; qualquer outra coisa -> null. */
export function normalizeHex(input) {
  const raw = String(input ?? "").trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(raw)) return `#${[...raw].map((c) => c + c).join("")}`;
  return /^[0-9a-f]{6}$/.test(raw) ? `#${raw}` : null;
}

/** Cor legível sobre o fundo `hex` (texto preto ou branco). */
export function readableOn(hex) {
  const h = normalizeHex(hex) ?? DEFAULT_COLOR;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Texto escuro (#111827, L≈0,01) ou branco: fica com o de maior contraste WCAG.
  return (luminance + 0.05) / 0.06 > 1.05 / (luminance + 0.05) ? "#111827" : "#ffffff";
}

export const byOrder = (items) => [...items].sort((a, b) => a.order - b.order || a.id - b.id);
export const nextOrder = (items) => (items.length ? Math.max(...items.map((i) => i.order)) + 1 : 0);

/** Move o item de `from` para `to` (nova lista). */
export function moveItem(list, from, to) {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}

/** Itens na ordem `orderedIds`, com `order` = posição (0, 1, 2...). */
export function applyOrder(items, orderedIds) {
  const byId = new Map(items.map((i) => [i.id, i]));
  return orderedIds.filter((id) => byId.has(id)).map((id, index) => ({ ...byId.get(id), order: index }));
}

/** Só os itens cuja posição mudou: `[{id, order}]`, um PATCH para cada. */
export function reorderPatches(items, orderedIds) {
  const current = new Map(items.map((i) => [i.id, i.order]));
  return orderedIds.map((id, index) => ({ id, order: index })).filter((p) => current.get(p.id) !== p.order);
}

export function validateWebhookUrl(value) {
  try {
    const url = new URL(String(value).trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Querystring do histórico: `endpoint` (id ou "") e `success` ("all" | "true" | "false"). */
export function deliveryQuery({ endpoint = "", success = "all" } = {}) {
  const q = new URLSearchParams();
  if (endpoint) q.set("endpoint", endpoint);
  if (success === "true" || success === "false") q.set("success", success);
  return q.toString();
}

/** Mensagem de 409 (em uso) e de 400 sem campo: o servidor já responde no idioma do `Accept-Language`. */
export const conflictMessage = (error) => (error?.status === 409 ? error.message : null);
