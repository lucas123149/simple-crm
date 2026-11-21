// Telefone no contrato da API: E.164 com "+" e DDI, 8 a 15 dígitos, sem zero depois do "+".
// O backend aceita "11999990000" mas o lê como DDI 1; por isso o front sempre manda o DDI.
import { app } from "@/config/app.js";

export const E164 = /^\+[1-9]\d{7,14}$/;
export const PHONE_EXAMPLE = "+5511999990000";
/** DDI padrão por idioma da interface (pode ser fixado com VITE_DEFAULT_DDI). */
const DDI_BY_LANGUAGE = { "pt-BR": "55", en: "1", es: "34" };

export const defaultDdi = (language) => app.defaultDdi || DDI_BY_LANGUAGE[language] || "55";

/**
 * Texto digitado -> "+<DDI><número>". Vazio (ou sem dígitos) continua vazio.
 * Com "+" respeita o DDI digitado; sem "+", até 11 dígitos é número nacional e ganha o DDI padrão;
 * mais que isso, já traz o DDI ("5511999990000").
 * @param {string} input
 * @param {string} [ddi]  só dígitos, ex.: "55"
 */
export function normalizePhone(input, ddi = defaultDdi()) {
  const raw = String(input ?? "").trim();
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (raw.startsWith("+")) return `+${digits}`;
  const national = digits.replace(/^0+/, ""); // 011... -> 11...
  if (national.length <= 11 && !national.startsWith(ddi)) return `+${ddi}${national}`;
  if (national.length <= 10) return `+${ddi}${national}`;
  return `+${national}`;
}

export const isValidPhone = (phone) => phone === "" || E164.test(phone);
