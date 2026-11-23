import { describe, expect, it } from "vitest";
import { buildSteps } from "./tour-steps.js";

const roles = (...on) => ({ seller: false, supervisor: false, configurator: false, developer: false, ...Object.fromEntries(on.map((r) => [r, true])) });
const everything = () => true;
const ids = (input) => buildSteps({ has: everything, mobile: false, ...input }).map((s) => s.id);

describe("buildSteps", () => {
  it("vendedor vê os passos do funil e do perfil, sem telas de outros papéis", () => {
    expect(ids({ roles: roles("seller") })).toEqual(["menu", "pipeline", "search", "drag", "open", "newDeal", "profile", "theme"]);
  });
  it("sem papel de vendedor não há passos de arrastar nem de novo negócio", () => {
    expect(ids({ roles: roles("supervisor") })).toEqual(["menu", "pipeline", "search", "open", "dashboard", "relatorios", "profile", "theme"]);
  });
  it("cada papel acrescenta a sua tela", () => {
    expect(ids({ roles: roles("configurator") })).toContain("configuracoes");
    expect(ids({ roles: roles("developer") })).toContain("ia");
    expect(ids({ roles: roles("developer") })).not.toContain("relatorios");
  });
  it("todos os papéis: 12 passos, na ordem certa", () => {
    expect(ids({ roles: roles("seller", "supervisor", "configurator", "developer") })).toEqual(["menu", "pipeline", "search", "drag", "open", "newDeal", "dashboard", "relatorios", "configuracoes", "ia", "profile", "theme"]);
  });
  it("pula passos cujo alvo não está na tela (ex.: coluna sem cards)", () => {
    const has = (selector) => !selector.includes('"card"');
    expect(ids({ roles: roles("seller"), has })).toEqual(["menu", "pipeline", "search", "newDeal", "profile", "theme"]);
  });
  it("no celular o menu aponta para o botão da gaveta e usa texto próprio", () => {
    const steps = buildSteps({ roles: roles("seller"), mobile: true, has: everything });
    expect(steps[0]).toMatchObject({ id: "menu", textKey: "menuMobile", selector: '[data-tour="menu-toggle"]', side: "bottom" });
    expect(steps.find((s) => s.id === "drag").textKey).toBe("dragMobile");
    expect(steps.find((s) => s.id === "open").textKey).toBe("open");
  });
  it("sem papéis carregados só sobram os passos comuns", () => {
    expect(ids({ roles: undefined })).toEqual(["menu", "pipeline", "search", "open", "profile", "theme"]);
  });
});
