import { describe, expect, it } from "vitest";
import { homePath, roleFor, visibleNav } from "./nav.js";

const roles = (...on) => ({ seller: false, supervisor: false, configurator: false, developer: false, ...Object.fromEntries(on.map((r) => [r, true])) });
const labels = (r) => visibleNav(r).map((i) => i.labelKey.split(".")[1]);

describe("página inicial", () => {
  it("quem acessa o Painel começa nele; os demais, no Funil", () => {
    expect(homePath(roles("seller", "supervisor"))).toBe("/dashboard");
    expect(homePath(roles("supervisor", "configurator"))).toBe("/dashboard");
    expect(homePath(roles("seller"))).toBe("/funil");
    expect(homePath(roles("configurator"))).toBe("/funil");
    expect(homePath(roles("developer"))).toBe("/funil");
    expect(homePath(undefined)).toBe("/funil");
  });
});

describe("menu por papel", () => {
  it("vendedor vê só o Funil", () => {
    expect(labels(roles("seller"))).toEqual(["funil"]);
  });
  it("cada papel libera o seu item", () => {
    expect(labels(roles("seller", "supervisor"))).toEqual(["funil", "dashboard", "relatorios"]);
    expect(labels(roles("configurator"))).toEqual(["funil", "configuracoes"]);
    expect(labels(roles("developer"))).toEqual(["funil", "ia"]);
  });
  it("todos os papéis veem tudo", () => {
    expect(labels(roles("seller", "supervisor", "configurator", "developer"))).toHaveLength(5);
  });
  it("mapeia a rota para o papel exigido", () => {
    expect(roleFor("/relatorios")).toBe("supervisor");
    expect(roleFor("/dashboard")).toBe("supervisor");
    expect(roleFor("/configuracoes/tags")).toBe("configurator");
    expect(roleFor("/funil")).toBeNull();
    expect(roleFor("/perfil")).toBeNull();
  });
});
