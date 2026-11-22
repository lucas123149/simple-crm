import { describe, expect, it } from "vitest";
import { canonicalMoney, draftFromDeal, isDirty, missingRequired, normalizeDecimal, splitErrors, toPayload } from "./deal-form.js";

const fields = [
  { key: "plano", type: "select", required: true },
  { key: "instalado", type: "bool", required: true },
  { key: "obs", type: "text", required: false },
];

describe("campanha do negócio", () => {
  it("lê o código do objeto e escreve o código (ou null para desligar)", () => {
    const deal = { title: "x", stage: 1, campaign: { id: 2, code: "black-friday", name: "Black Friday" } };
    expect(draftFromDeal(deal).campaign).toBe("black-friday");
    expect(toPayload(draftFromDeal(deal)).campaign).toBe("black-friday");
    expect(toPayload({ ...draftFromDeal(deal), campaign: "" }).campaign).toBeNull();
    expect(draftFromDeal({ title: "x", stage: 1, campaign: null }).campaign).toBe("");
  });
});

describe("formulário do negócio", () => {
  it("normaliza decimais digitados à brasileira ou à americana", () => {
    expect(normalizeDecimal("1.234,56")).toBe("1234.56");
    expect(normalizeDecimal("1234.56")).toBe("1234.56");
    expect(normalizeDecimal("1,234.56")).toBe("1234.56");
    expect(normalizeDecimal("99,9")).toBe("99.9");
    expect(normalizeDecimal("")).toBe("0");
  });

  it("respeita os separadores do idioma na digitação ambígua", () => {
    const pt = { decimal: ",", group: "." };
    const en = { decimal: ".", group: "," };
    expect(normalizeDecimal("2.062", pt)).toBe("2062"); // 3 dígitos depois do ponto = milhar em pt-BR
    expect(normalizeDecimal("2,062", en)).toBe("2062");
    expect(normalizeDecimal("2062,5", pt)).toBe("2062.5");
    expect(normalizeDecimal("1.234.567,8", pt)).toBe("1234567.8");
    expect(normalizeDecimal("R$ 10,50", pt)).toBe("10.50");
    expect(canonicalMoney("2062,5", pt)).toBe("2062.50");
    expect(canonicalMoney("7", pt)).toBe("7.00");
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
