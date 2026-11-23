import { beforeEach, describe, expect, it } from "vitest";
import { app } from "@/config/app.js";
import { brand } from "@/config/brand.js";
import { applyRemoteConfig, loadRemoteConfig } from "./remote.js";

const original = { ...brand, currency: app.currency, publicLeads: app.publicLeads, staleDays: app.staleDays, apiDocsUrl: app.apiDocsUrl };
beforeEach(() => {
  app.publicLeads = original.publicLeads;
  app.staleDays = original.staleDays;
  app.apiDocsUrl = original.apiDocsUrl;
  Object.assign(brand, original);
  app.currency = original.currency;
});

const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

describe("configuração do servidor", () => {
  it("aplica nome, logo, cor, rodapé, moeda e devolve o idioma sugerido", () => {
    const locale = applyRemoteConfig({ app_name: "Acme CRM", logo_url: "/media/logo.png", brand_color: "#112233", currency: "USD", default_locale: "en", login_footer: " Acme Ltda " });
    expect(brand).toMatchObject({ name: "Acme CRM", logoUrl: "/media/logo.png", color: "#112233", loginFooter: "Acme Ltda" });
    expect(app.currency).toBe("USD");
    expect(locale).toBe("en");
    expect(document.title).toBe("Acme CRM");
  });

  it("lê captura pública e dias para card parado, ignorando valores inválidos", () => {
    applyRemoteConfig({ public_leads_enabled: true, stale_days: 7 });
    expect([app.publicLeads, app.staleDays]).toEqual([true, 7]);
    applyRemoteConfig({ public_leads_enabled: "sim", stale_days: 0 });
    expect([app.publicLeads, app.staleDays]).toEqual([false, 7]);
    applyRemoteConfig({ stale_days: "x" });
    expect(app.staleDays).toBe(7);
  });

  it("lê o endereço da documentação da API e esconde se vier vazio ou inseguro", () => {
    applyRemoteConfig({ api_docs_url: "/api/docs/" });
    expect(app.apiDocsUrl).toBe("/api/docs/");
    applyRemoteConfig({ api_docs_url: "https://docs.exemplo.com/api" });
    expect(app.apiDocsUrl).toBe("https://docs.exemplo.com/api");
    applyRemoteConfig({ api_docs_url: "" });
    expect(app.apiDocsUrl).toBe("");
    applyRemoteConfig({ api_docs_url: "/api/docs/" });
    applyRemoteConfig({});
    expect(app.apiDocsUrl).toBe("");
    applyRemoteConfig({ api_docs_url: "javascript:alert(1)" });
    expect(app.apiDocsUrl).toBe("");
  });

  it("ignora valores inválidos e mantém os anteriores", () => {
    const before = { ...brand };
    applyRemoteConfig({ app_name: "  ", brand_color: "azul", currency: "reais", logo_url: "javascript:alert(1)" });
    expect(brand.name).toBe(before.name);
    expect(brand.color).toBe(before.color);
    expect(brand.logoUrl).toBe("");
    expect(app.currency).toBe(original.currency);
  });

  it("logo_url null volta ao logo padrão", () => {
    brand.logoUrl = "/x.png";
    applyRemoteConfig({ logo_url: null });
    expect(brand.logoUrl).toBe("");
  });

  it("falha de rede, erro HTTP ou JSON ruim não derrubam o app", async () => {
    expect(await loadRemoteConfig({ fetchImpl: () => Promise.reject(new Error("rede")) })).toBeNull();
    expect(await loadRemoteConfig({ fetchImpl: () => json({}, 500) })).toBeNull();
    expect(await loadRemoteConfig({ fetchImpl: () => Promise.resolve(new Response("<html>", { status: 200 })) })).toBeNull();
    expect(brand.name).toBe(original.name);
  });

  it("estoura o tempo e segue com os padrões", async () => {
    const never = (_url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("abortado"))));
    expect(await loadRemoteConfig({ fetchImpl: never, timeoutMs: 20 })).toBeNull();
  });
});
