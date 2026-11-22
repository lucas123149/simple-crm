// Equipe = supervisor + quem o tem como supervisor direto (um nível). Funções puras (team.test.js).

/** `supervisor` vem como `{id, name}` (ou null); aceita também só o id. */
export const supervisorId = (user) => user?.supervisor?.id ?? (typeof user?.supervisor === "number" ? user.supervisor : null);

/** Usuários que supervisionam alguém: são as opções do filtro `team`. */
export function supervisorsOf(users = []) {
  const ids = new Set(users.map(supervisorId).filter(Boolean));
  return users.filter((u) => ids.has(u.id));
}

/** Nome do supervisor de um usuário (ou ""). */
export function supervisorName(user, users = []) {
  return user?.supervisor?.name ?? users.find((u) => u.id === supervisorId(user))?.name ?? "";
}

/** Quem pode ser escolhido como supervisor de `user`: qualquer outro, exceto quem já responde a ele (evita ciclo). */
export function supervisorCandidates(user, users = []) {
  return users.filter((u) => u.id !== user.id && supervisorId(u) !== user.id);
}