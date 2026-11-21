// Configuração de execução que não é marca.
const currency = String(import.meta.env.VITE_CURRENCY ?? "").trim().toUpperCase();

export const app = {
  /** VITE_CURRENCY: código ISO 4217 usado em todos os valores (padrão BRL). */
  currency: /^[A-Z]{3}$/.test(currency) ? currency : "BRL",
};
