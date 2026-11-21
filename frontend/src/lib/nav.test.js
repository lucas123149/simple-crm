import { describe, expect, it } from "vitest";
import { roleFor, visibleNav } from "./nav.js";

const roles = (...on) => ({ seller: false, supervisor: false, configurator: false, developer: false, ...Object.fromEntries(on.map((r) => [r, true])) });
const labels = (r) => visibleNav(r).map((i) => i.label);

describe("menu por papel", () => {
  it("vendedor vê só o Funil", () => {
    expect(labels(roles("seller"))).toEqual(["Funil"]);
  });
  it("cada papel libera o seu item", () => {
    expect(labels(roles("seller", "supervisor"))).toEqual(["Funil", "Relatórios"]);
    expect(labels(roles("configurator"))).toEqual(["Funil", "Configurações"]);
    expect(labels(roles("developer"))).toEqual(["Funil", "IA e API"]);
  });
  it("todos os papéis veem tudo", () => {
    expect(labels(roles("seller", "supervisor", "configurator", "developer"))).toHaveLength(4);
  });
  it("mapeia a rota para o papel exigido", () => {
    expect(roleFor("/relatorios")).toBe("supervisor");
    expect(roleFor("/configuracoes/tags")).toBe("configurator");
    expect(roleFor("/funil")).toBeNull();
    expect(roleFor("/perfil")).toBeNull();
  });
});
