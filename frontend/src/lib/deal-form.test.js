import { describe, expect, it } from "vitest";
import { draftFromDeal, isDirty, missingRequired, normalizeDecimal, splitErrors, toPayload } from "./deal-form.js";

const fields = [
  { key: "plano", type: "select", required: true },
  { key: "instalado", type: "bool", required: true },
  { key: "obs", type: "text", required: false },
];

describe("formulário do negócio", () => {
  it("normaliza decimais digitados à brasileira ou à americana", () => {
    expect(normalizeDecimal("1.234,56")).toBe("1234.56");
    expect(normalizeDecimal("1234.56")).toBe("1234.56");
    expect(normalizeDecimal("1,234.56")).toBe("1234.56");
    expect(normalizeDecimal("99,9")).toBe("99.9");
    expect(normalizeDecimal("")).toBe("0");
  });

  it("aponta só obrigatórios vazios (bool false vale como preenchido)", () => {
    expect(missingRequired(fields, {})).toEqual(["plano"]);
    expect(missingRequired(fields, { plano: "300 mega", instalado: false })).toEqual([]);
    expect(missingRequired(fields, { plano: "  ".trim() })).toEqual(["plano"]);
  });

  it("monta o payload e só manda a etapa na criação", () => {
    const draft = { ...draftFromDeal({ title: " Novo ", stage: 1, source: "", value: "1.500,5", form_data: { plano: "", x: 1 } }) };
    const patch = toPayload(draft);
    expect(patch.title).toBe("Novo");
    expect(patch.source).toBeNull();
    expect(patch.value).toBe("1500.5");
    expect(patch.form_data).toEqual({ x: 1 });
    expect("stage" in patch).toBe(false);
    expect(toPayload(draft, { create: true }).stage).toBe(1);
  });

  it("detecta alterações", () => {
    const original = draftFromDeal({ title: "A", stage: 1, value: "10.00", tags: ["x"] });
    expect(isDirty({ ...original }, original)).toBe(false);
    expect(isDirty({ ...original, tags: ["x", "y"] }, original)).toBe(true);
  });

  it("separa erros por campo, formulário do funil e detail", () => {
    const e = { data: { phone: ["Use o formato E.164."], form_data: { plano: ["Este campo é obrigatório."] }, detail: "x" } };
    expect(splitErrors({ data: e.data })).toEqual({ fields: { phone: "Use o formato E.164." }, formData: { plano: "Este campo é obrigatório." }, detail: "x" });
    expect(splitErrors(null)).toEqual({ fields: {}, formData: {}, detail: "" });
  });
});
