// Configuração de execução que não é marca.
const currency = String(import.meta.env.VITE_CURRENCY ?? "").trim().toUpperCase();

const avatarMb = Number(import.meta.env.VITE_AVATAR_MAX_MB);

export const app = {
  /** VITE_CURRENCY: código ISO 4217 usado em todos os valores (padrão BRL). */
  currency: /^[A-Z]{3}$/.test(currency) ? currency : "BRL",
  /** VITE_AVATAR_MAX_MB: limite da foto de perfil no cliente (o servidor tem o seu: AVATAR_MAX_MB, padrão 2). */
  avatarMaxMb: Number.isFinite(avatarMb) && avatarMb > 0 ? avatarMb : 2,
};
