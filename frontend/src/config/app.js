// Configuração de execução que não é marca.
const currency = String(import.meta.env.VITE_CURRENCY ?? "").trim().toUpperCase();

const ddi = String(import.meta.env.VITE_DEFAULT_DDI ?? "").replace(/\D/g, "");
const avatarMb = Number(import.meta.env.VITE_AVATAR_MAX_MB);

export const app = {
  /** VITE_CURRENCY: código ISO 4217 usado em todos os valores (padrão BRL). */
  currency: /^[A-Z]{3}$/.test(currency) ? currency : "BRL",
  /** VITE_DEFAULT_DDI: DDI padrão dos telefones (só dígitos). Vazio = segue o idioma (pt-BR +55, en +1, es +34). */
  defaultDdi: ddi,
  /** VITE_AVATAR_MAX_MB: limite da foto de perfil no cliente (o servidor tem o seu: AVATAR_MAX_MB, padrão 2). */
  /** `public_leads_enabled` do /config/: sem ele o link e o formulário público de campanha ficam escondidos. */
  publicLeads: false,
  /** `stale_days` do /config/ (CRM_STALE_DAYS): depois de quantos dias sem mexer o card vira "parado". */
  staleDays: 14,
  /** `api_docs_url` do /config/ (Swagger UI): vazio = sem botão de documentação. Relativo resolve na origem atual. */
  apiDocsUrl: "",
  avatarMaxMb: Number.isFinite(avatarMb) && avatarMb > 0 ? avatarMb : 2,
};
