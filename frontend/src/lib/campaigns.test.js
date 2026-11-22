import { describe, expect, it } from "vitest";
import { campaignLink, campaignStatus, leadSnippet, slugify } from "./campaigns.js";

const today = new Date(2026, 10, 21);

describe("campanhas", () => {
  it("gera o código a partir do nome", () => {
    expect(slugify("Black Friday 2026!")).toBe("black-friday-2026");
    expect(slugify("  Promoção  de Verão ")).toBe("promocao-de-verao");
    expect(slugify("!!!")).toBe("");
  });
  it("descobre a situação da campanha", () => {
    const base = { active: true, valid_from: null, valid_until: null, max_uses: null, leads: 0 };
    expect(campaignStatus(base, today)).toBe("live");
    expect(campaignStatus({ ...base, active: false }, today)).toBe("inactive");
    expect(campaignStatus({ ...base, valid_from: "2026-11-22" }, today)).toBe("scheduled");
    expect(campaignStatus({ ...base, valid_until: "2026-11-20" }, today)).toBe("expired");
    expect(campaignStatus({ ...base, valid_until: "2026-11-21" }, today)).toBe("live");
    expect(campaignStatus({ ...base, max_uses: 5, leads: 5 }, today)).toBe("exhausted");
    expect(campaignStatus({ ...base, max_uses: 5, leads: 4 }, today)).toBe("live");
  });
  it("monta o link rastreável sem inventar domínio", () => {
    expect(campaignLink("https://lp.exemplo.com/oferta", "black-friday")).toBe("https://lp.exemplo.com/oferta?campaign=black-friday");
    expect(campaignLink("https://lp.exemplo.com/?a=1", "x")).toBe("https://lp.exemplo.com/?a=1&campaign=x");
    expect(campaignLink("", "x")).toBe("");
    expect(campaignLink("javascript:alert(1)", "x")).toBe("");
    expect(campaignLink("lp.exemplo.com", "x")).toBe("");
  });
  it("o trecho do formulário usa a origem da API, o código e a isca", () => {
    const labels = { name: "Nome", phone: "Telefone", email: "E-mail", message: "Mensagem", send: "Enviar", thanks: "Obrigado!", error: "Falhou" };
    const html = leadSnippet({ apiBase: "https://crm.exemplo.com/", code: "black-friday", labels });
    expect(html).toContain('"https://crm.exemplo.com/api/v1/public"');
    expect(html).toContain('CAMPAIGN = "black-friday"');
    expect(html).toContain('name="website"');
    expect(html).toContain("/visit/");
    expect(html).not.toContain("crm.exemplo.com//");
  });
});