// Equipe = supervisor + quem o tem como supervisor direto (um nível). Funções puras (team.test.js).

/** Usuários que supervisionam alguém: são as opções do filtro `team`. */
export function supervisorsOf(users = []) {
  const ids = new Set(users.map((u) => u.supervisor).filter(Boolean));
  return users.filter((u) => ids.has(u.id));
}

/** Nome do supervisor de um usuário (ou ""). */
export function supervisorName(user, users = []) {
  return users.find((u) => u.id === user?.supervisor)?.name ?? "";
}

/** Quem pode ser escolhido como supervisor de `user`: qualquer outro, exceto quem já responde a ele (evita ciclo). */
export function supervisorCandidates(user, users = []) {
  return users.filter((u) => u.id !== user.id && u.supervisor !== user.id);
}