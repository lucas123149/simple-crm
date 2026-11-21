import { describe, expect, it } from "vitest";
import i18n, { i18nReady, normalizeLanguage } from "./index.js";
import { formatMoney } from "@/lib/format.js";

describe("idioma", () => {
  it("mapeia o idioma do navegador para um suportado", () => {
    expect(normalizeLanguage("pt")).toBe("pt-BR");
    expect(normalizeLanguage("pt-PT")).toBe("pt-BR");
    expect(normalizeLanguage("en-US")).toBe("en");
    expect(normalizeLanguage("es-MX")).toBe("es");
    expect(normalizeLanguage("fr")).toBe("pt-BR");
    expect(normalizeLanguage(undefined)).toBe("pt-BR");
  });
  it("formata moeda no idioma ativo, com a moeda configurada (BRL por padrão)", async () => {
    await i18nReady;
    await i18n.changeLanguage("pt-BR");
    expect(formatMoney("1500")).toMatch(/R\$\s?1\.500,00/);
    expect(formatMoney("1500", { currency: "USD" })).toMatch(/\$\s?1\.500,00/);
    await i18n.changeLanguage("en");
    expect(formatMoney("1500", { currency: "USD" })).toBe("$1,500.00");
    expect(formatMoney("1500")).toBe("R$1,500.00"); // símbolo, não "BRL"
    await i18n.changeLanguage("es");
    expect(formatMoney("1500")).not.toContain("BRL");
    expect(formatMoney("1500")).toContain("R$");
    await i18n.changeLanguage("en");
  });
});
