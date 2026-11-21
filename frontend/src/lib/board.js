// Regras puras do kanban: agrupar, filtrar e somar. Valores em centavos (inteiros)
// para a soma da coluna não acumular erro de ponto flutuante.

/** @typedef {import("@/lib/types.js").Deal} Deal */
/** @typedef {import("@/lib/types.js").Stage} Stage */

export const toCents = (decimal) => Math.round((Number(decimal) || 0) * 100);

/** Mais recentemente mexido primeiro. */
const byUpdatedDesc = (a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : b.id - a.id);

/**
 * @param {Stage[]} stages
 * @param {Deal[]} deals
 * @returns {{stage: Stage, deals: Deal[], count: number, value: number, recurring: number}[]}
 */
export function groupByStage(stages, deals) {
  return [...stages]
    .sort((a, b) => a.order - b.order)
    .map((stage) => {
      const inStage = deals.filter((d) => d.stage === stage.id).sort(byUpdatedDesc);
      return {
        stage,
        deals: inStage,
        count: inStage.length,
        value: inStage.reduce((sum, d) => sum + toCents(d.value), 0) / 100,
        recurring: inStage.reduce((sum, d) => sum + toCents(d.recurring_value), 0) / 100,
      };
    });
}

const fold = (text) => String(text ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Busca rápida (título, contato, telefone, e-mail, origem) e filtro por tag. */
export function filterDeals(deals, { search = "", tag = "" } = {}) {
  const needle = fold(search.trim());
  return deals.filter((d) => {
    if (tag && !d.tags?.includes(tag)) return false;
    if (!needle) return true;
    return [d.title, d.contact_name, d.phone, d.email, d.source, d.owner_name].some((v) => fold(v).includes(needle));
  });
}

/** Etapa de destino ao soltar: `over` é o id da coluna (ou de um card, que vale pela etapa dele). */
export function targetStage(overId, stages) {
  const id = typeof overId === "string" && overId.startsWith("stage-") ? Number(overId.slice(6)) : null;
  return stages.some((s) => s.id === id) ? id : null;
}

/** O cartão arrastado nunca passa da borda da tela: no celular, um "fixed" além da borda alarga a página e ela rola de lado. */
export function keepInsideWindow({ transform, draggingNodeRect, windowRect }) {
  if (!draggingNodeRect || !windowRect) return transform;
  const min = -draggingNodeRect.left;
  const max = windowRect.width - draggingNodeRect.right;
  return { ...transform, x: Math.min(Math.max(transform.x, min), Math.max(min, max)) };
}
