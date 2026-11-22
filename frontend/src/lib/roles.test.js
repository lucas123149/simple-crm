import { describe, expect, it } from "vitest";
import { ownerLocked, seesAllDeals } from "./roles.js";

describe("escopo por papel", () => {
  it("vendedor puro (ou sem papel) fica travado", () => {
    expect(ownerLocked({ roles: { seller: true } })).toBe(true);
    expect(ownerLocked({ roles: {} })).toBe(true);
    expect(seesAllDeals({ roles: { seller: true } })).toBe(false);
  });
  it("supervisor, configurador e desenvolvedor veem tudo", () => {
    for (const role of ["supervisor", "configurator", "developer"]) {
      expect(seesAllDeals({ roles: { seller: true, [role]: true } })).toBe(true);
      expect(ownerLocked({ roles: { [role]: true } })).toBe(false);
    }
  });
  it("sem usuário carregado não trava nada", () => {
    expect(ownerLocked(null)).toBe(false);
  });
});