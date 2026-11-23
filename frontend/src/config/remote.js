// Marca e preferências vindas do servidor (GET /api/v1/config/, público). Hoje vale por
// instalação; no SaaS a mesma rota passa a responder por cliente, sem mudar o formato.
// Se a chamada falhar, ficam os valores das variáveis VITE_* (config/brand.js e config/app.js).
import { app } from "@/config/app.js";
import { applyBrand, brand } from "@/config/brand.js";

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const text = (v) => (typeof v === "string" ? v.trim() : "");
// Logo só de mesma origem ou https/http (nada de javascript:).
const safeUrl = (v) => (/^(\/(?!\/)|https?:\/\/)/i.test(text(v)) ? text(v) : "");

/**
 * Mescla a resposta nos objetos de configuração. Campo ausente ou inválido é ignorado
 * (continua o valor anterior). Devolve a sugestão de idioma, se houver.
 * @param {Record<string, unknown>|null} data
 * @returns {string|null} default_locale
 */
export function applyRemoteConfig(data) {
  if (!data || typeof data !== "object") return null;
  if (text(data.app_name)) brand.name = text(data.app_name);
  if ("logo_url" in data) brand.logoUrl = safeUrl(data.logo_url);
  if (HEX.test(text(data.brand_color))) brand.color = text(data.brand_color);
  if (typeof data.login_footer === "string") brand.loginFooter = data.login_footer.trim();
  if (/^[A-Z]{3}$/.test(text(data.currency))) app.currency = text(data.currency);
  app.publicLeads = data.public_leads_enabled === true;
  if (Number.isInteger(data.stale_days) && data.stale_days >= 1) app.staleDays = data.stale_days;
  app.apiDocsUrl = safeUrl(data.api_docs_url);
  applyBrand();
  return text(data.default_locale) || null;
}

/** Busca a configuração com limite de tempo; qualquer falha devolve null e o app segue com as VITE_*. */
export async function loadRemoteConfig({ timeoutMs = 2500, fetchImpl = globalThis.fetch } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetchImpl("/api/v1/config/", { headers: { Accept: "application/json" }, signal: controller.signal });
    if (!resp.ok) return null;
    return applyRemoteConfig(await resp.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
