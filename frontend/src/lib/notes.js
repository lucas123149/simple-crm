// Anotações do negócio (GET/POST /deals/{id}/notes/). Funções puras (notes.test.js).

export const NOTE_MAX = 5000;

/** Só o autor ou um supervisor apaga (a API recusa com 403 nos outros casos). */
export const canDeleteNote = (note, me) => !!me && (note.author?.id === me.id || !!me.roles?.supervisor);

/** Mais recentes primeiro; empate pelo id. Notas ainda não confirmadas (id temporário) ficam no topo. */
export function sortNotes(notes) {
  return [...notes].sort((a, b) => (b.pending ? 1 : 0) - (a.pending ? 1 : 0) || new Date(b.created_at) - new Date(a.created_at) || String(b.id).localeCompare(String(a.id), undefined, { numeric: true }));
}

/** Nota provisória para a atualização otimista (some quando a resposta chega). */
export function optimisticNote(text, me, now = new Date()) {
  return { id: `tmp-${now.getTime()}`, text, author: { id: me.id, name: me.name, avatar: me.avatar ?? null }, created_at: now.toISOString(), pending: true };
}

/** Texto pronto para enviar: sem espaços nas pontas; "" não envia. */
export const noteText = (raw) => String(raw ?? "").trim();