import { describe, expect, it } from "vitest";
import { dealAlerts, daysSince, splitAlerts } from "./deal-alerts.js";

const now = new Date("2026-11-21T12:00:00-03:00").getTime();
const day = 86_400_000;
const ok = { contact: 5, value: "100.00", duplicate_contact: false, updated_at: new Date(now - day).toISOString() };
const keys = (deal, staleDays = 14) => dealAlerts(deal, { staleDays, now }).map((a) => a.key);

describe("alertas do card", () => {
  it("negócio em dia não tem alerta", () => {
    expect(keys(ok)).toEqual([]);
  });
  it("sem contato e valor zero", () => {
    expect(keys({ ...ok, contact: null })).toEqual(["noContact"]);
    expect(keys({ ...ok, value: "0.00" })).toEqual(["zeroValue"]);
  });
  it("parado só depois de stale_days (exatamente o limite ainda não é)", () => {
    expect(keys({ ...ok, updated_at: new Date(now - 14 * day).toISOString() })).toEqual([]);
    expect(dealAlerts({ ...ok, updated_at: new Date(now - 15 * day).toISOString() }, { staleDays: 14, now })).toEqual([{ key: "stale", days: 15 }]);
    expect(keys({ ...ok, updated_at: new Date(now - 8 * day).toISOString() }, 7)).toEqual(["stale"]);
  });
  it("data inválida ou no futuro não vira parado", () => {
    expect(keys({ ...ok, updated_at: "xx" })).toEqual([]);
    expect(daysSince(new Date(now + day).toISOString(), now)).toBe(0);
  });
  it("ordena por gravidade e mostra no máximo 2 ícones + N", () => {
    const all = dealAlerts({ contact: null, value: "0", duplicate_contact: true, updated_at: new Date(now - 30 * day).toISOString() }, { staleDays: 14, now });
    expect(all.map((a) => a.key)).toEqual(["duplicate", "stale", "noContact", "zeroValue"]);
    const { shown, hidden } = splitAlerts(all);
    expect(shown.map((a) => a.key)).toEqual(["duplicate", "stale"]);
    expect(hidden.map((a) => a.key)).toEqual(["noContact", "zeroValue"]);
    expect(splitAlerts(all.slice(0, 2)).hidden).toEqual([]);
  });
});