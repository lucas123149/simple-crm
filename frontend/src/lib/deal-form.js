// Rascunho do negócio no modal: converte de/para a API e valida o formulário do funil.

/** @typedef {import("@/lib/types.js").Deal} Deal */
/** @typedef {import("@/lib/types.js").FormField} FormField */

/** "1.234,56" ou "1234.56" -> "1234.56" (a API quer decimal com ponto). */
export function normalizeDecimal(input) {
  const raw = String(input ?? "").trim().replace(/\s/g, "");
  if (!raw) return "0";
  const lastComma = raw.lastIndexOf(",");
  const lastDot = raw.lastIndexOf(".");
  if (lastComma > lastDot) return raw.replace(/\./g, "").replace(",", ".");
  return raw.replace(/,/g, "");
}

export const emptyDraft = (stageId) => ({
  title: "",
  contact: null,
  contact_name: "",
  stage: stageId ?? null,
  source: "",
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
    phone: draft.phone.trim(),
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
