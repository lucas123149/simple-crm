import { numberSeparators } from "@/lib/format.js";
import { normalizePhone } from "@/lib/phone.js";

// Rascunho do negócio no modal: converte de/para a API e valida o formulário do funil.

/** @typedef {import("@/lib/types.js").Deal} Deal */
/** @typedef {import("@/lib/types.js").FormField} FormField */

/**
 * Texto digitado -> decimal com ponto, que é o que a API quer. Aceita a digitação natural
 * do idioma ("2.062,50" em pt-BR, "2,062.50" em en) e também o outro estilo quando não há ambiguidade.
 * @param {string} input
 * @param {{decimal: string, group: string}} [seps]  separadores do idioma (padrão: idioma ativo)
 */
export function normalizeDecimal(input, seps = numberSeparators()) {
  const raw = String(input ?? "").replace(/[^\d.,-]/g, "");
  if (!/\d/.test(raw)) return "0";
  const negative = raw.startsWith("-");
  const text = raw.replace(/-/g, "");
  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  let decimalAt = -1;
  if (lastComma >= 0 && lastDot >= 0) {
    decimalAt = Math.max(lastComma, lastDot); // com os dois, o último é o decimal
  } else {
    const idx = Math.max(lastComma, lastDot);
    if (idx >= 0) {
      const sep = text[idx];
      const count = text.split(sep).length - 1;
      const digitsAfter = text.length - idx - 1;
      if (count === 1 && (sep === seps.decimal || digitsAfter !== 3)) decimalAt = idx;
    }
  }
  const whole = (decimalAt >= 0 ? text.slice(0, decimalAt) : text).replace(/\D/g, "") || "0";
  const frac = decimalAt >= 0 ? text.slice(decimalAt + 1).replace(/\D/g, "") : "";
  return `${negative ? "-" : ""}${whole}${frac ? `.${frac}` : ""}`;
}

/** Igual a `normalizeDecimal`, mas sempre com 2 casas ("2062.5" -> "2062.50"). */
export function canonicalMoney(input, seps) {
  const [whole, frac = ""] = normalizeDecimal(input, seps).split(".");
  return `${whole}.${frac.padEnd(2, "0").slice(0, 2)}`;
}

export const emptyDraft = (stageId) => ({
  title: "",
  contact: null,
  contact_name: "",
  stage: stageId ?? null,
  source: "",
  campaign: "",
  phone: "",
  email: "",
  value: "0",
  recurring_value: "0",
  owner: null,
  tags: [],
  form_data: {},
});

/** @param {Deal} deal */
export const draftFromDeal = (deal) => ({
  title: deal.title ?? "",
  contact: deal.contact ?? null,
  contact_name: deal.contact_name ?? "",
  stage: deal.stage,
  source: deal.source ?? "",
  campaign: deal.campaign?.code ?? "",
  phone: deal.phone ?? "",
  email: deal.email ?? "",
  value: deal.value ?? "0",
  recurring_value: deal.recurring_value ?? "0",
  owner: deal.owner ?? null,
  tags: [...(deal.tags ?? [])],
  form_data: { ...(deal.form_data ?? {}) },
});

const isBlank = (v) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

/** Chaves dos campos obrigatórios do funil que estão vazios (bool `false` conta como preenchido). */
export function missingRequired(fields, formData) {
  return fields.filter((f) => f.required && f.type !== "bool" && isBlank(formData?.[f.key])).map((f) => f.key);
}

/** Corpo do POST/PATCH. A etapa só vai na criação; mover usa /move/. */
export function toPayload(draft, { create = false } = {}) {
  const body = {
    title: draft.title.trim(),
    contact: draft.contact,
    source: draft.source.trim() || null,
    campaign: draft.campaign || null,
    phone: normalizePhone(draft.phone),
    email: draft.email.trim(),
    value: normalizeDecimal(draft.value),
    recurring_value: normalizeDecimal(draft.recurring_value),
    owner: draft.owner,
    tags: draft.tags,
    form_data: Object.fromEntries(Object.entries(draft.form_data).filter(([, v]) => !isBlank(v))),
  };
  if (create) body.stage = draft.stage;
  return body;
}

export function isDirty(draft, original) {
  return JSON.stringify(toPayload(draft)) !== JSON.stringify(toPayload(original));
}

/**
 * Erros 400 da API -> { campo: "msg" } e { formData: { chave: "msg" } }.
 * `{"form_data": {"plano": ["..."]}}` vira formData.plano.
 */
export function splitErrors(error) {
  const data = error?.data;
  const fields = {};
  const formData = {};
  if (data && typeof data === "object") {
    for (const [key, value] of Object.entries(data)) {
      if (key === "detail") continue;
      if (key === "form_data" && value && typeof value === "object" && !Array.isArray(value)) {
        for (const [k, v] of Object.entries(value)) formData[k] = Array.isArray(v) ? v.join(" ") : String(v);
      } else {
        fields[key] = Array.isArray(value) ? value.join(" ") : typeof value === "string" ? value : JSON.stringify(value);
      }
    }
  }
  return { fields, formData, detail: typeof data?.detail === "string" ? data.detail : "" };
}
