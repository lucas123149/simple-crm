// Seleção de linhas do relatório (para "Exportar selecionados"). Funções puras (selection.test.js).

/** O CSV vai por link (?ids=1,2,3): o limite mantém a URL abaixo de uns 3 KB. */
export const MAX_SELECTED = 300;

/** Liga/desliga um id. Devolve um Set novo; `limited` avisa que bateu no limite. */
export function toggleId(selected, id) {
  const next = new Set(selected);
  if (next.delete(id)) return { next, limited: false };
  if (next.size >= MAX_SELECTED) return { next: selected, limited: true };
  next.add(id);
  return { next, limited: false };
}

/** Marca (on) ou desmarca todas as linhas da página; só marca até o limite. */
export function togglePage(selected, ids, on) {
  const next = new Set(selected);
  let limited = false;
  for (const id of ids) {
    if (!on) next.delete(id);
    else if (next.has(id)) continue;
    else if (next.size >= MAX_SELECTED) limited = true;
    else next.add(id);
  }
  return { next, limited };
}

/** "all" | "some" | "none" para o checkbox do cabeçalho. */
export function pageState(selected, ids) {
  const n = ids.filter((id) => selected.has(id)).length;
  return n === 0 ? "none" : n === ids.length ? "all" : "some";
}

/** Valor de `ids=` (ordem estável). */
export const idsParam = (selected) => [...selected].sort((a, b) => a - b).join(",");