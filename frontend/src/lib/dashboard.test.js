import { describe, expect, it } from "vitest";
import { activeDashPeriod, barShare, dashboardQuery, dashboardUrlQuery, delta, deltaDirection, mergeSeries, parseDashboard, rankingHref } from "./dashboard.js";

const today = new Date(2026, 10, 21); // 21/11/2026
const parse = (qs) => parseDashboard(new URLSearchParams(qs), today);

describe("parseDashboard", () => {
  it("sem datas usa os últimos 30 dias, explícitos", () => {
    expect(parse("")).toMatchObject({ date_from: "2026-10-23", date_to: "2026-11-21", metric: "new_deals", pipeline: "", team: "" });
  });
  it("só `to` volta 30 dias; só `from` vai até hoje", () => {
    expect(parse("date_to=2026-11-10")).toMatchObject({ date_from: "2026-10-12", date_to: "2026-11-10" });
    expect(parse("date_from=2026-11-01")).toMatchObject({ date_from: "2026-11-01", date_to: "2026-11-21" });
  });
  it("inverte datas trocadas e ignora lixo", () => {
    expect(parse("date_from=2026-11-10&date_to=2026-11-01")).toMatchObject({ date_from: "2026-11-01", date_to: "2026-11-10" });
    expect(parse("pipeline=abc&team=-1&metric=x")).toMatchObject({ pipeline: "", team: "", metric: "new_deals" });
    expect(parse("pipeline=3&team=7&metric=won_value")).toMatchObject({ pipeline: "3", team: "7", metric: "won_value" });
  });
});

describe("atalhos e URL", () => {
  it("reconhece o atalho ativo, inclusive 90 dias", () => {
    expect(activeDashPeriod(parse(""), today)).toBe("last30");
    expect(activeDashPeriod(parse("date_from=2026-08-24&date_to=2026-11-21"), today)).toBe("last90");
    expect(activeDashPeriod(parse("date_from=2026-11-01&date_to=2026-11-30"), today)).toBe("thisMonth");
    expect(activeDashPeriod(parse("date_from=2026-11-02&date_to=2026-11-03"), today)).toBeNull();
  });
  it("a URL só guarda o que foge do padrão", () => {
    expect(dashboardUrlQuery(parse(""), today)).toBe("");
    expect(dashboardUrlQuery(parse("pipeline=2&metric=won_value&date_from=2026-11-01&date_to=2026-11-30"), today)).toBe("date_from=2026-11-01&date_to=2026-11-30&pipeline=2&metric=won_value");
  });
  it("monta a consulta da API com from/to", () => {
    expect(dashboardQuery(parse("pipeline=2&team=5"))).toBe("from=2026-10-23&to=2026-11-21&pipeline=2&team=5");
  });
});

describe("delta", () => {
  it("anterior zero não tem percentual (vira —)", () => {
    expect(delta(5, 0)).toBeNull();
    expect(delta("0.00", "0.00")).toBeNull();
    expect(deltaDirection(null)).toBeNull();
  });
  it("calcula alta e queda", () => {
    expect(delta(150, 100)).toBe(50);
    expect(delta("30.00", "60.00")).toBe(-50);
    expect(deltaDirection(delta(150, 100))).toBe("up");
    expect(deltaDirection(delta(1, 2))).toBe("down");
    expect(deltaDirection(delta(5, 5))).toBe("flat");
    expect(deltaDirection(0.01)).toBe("flat");
  });
});

describe("séries e rankings", () => {
  it("junta atual e anterior pelo índice, convertendo decimais", () => {
    const merged = mergeSeries([{ date: "2026-11-01", won_value: "10.50" }, { date: "2026-11-02", won_value: "0.00" }], [{ date: "2026-10-01", won_value: "5.00" }], "won_value");
    expect(merged).toEqual([
      { date: "2026-11-01", previousDate: "2026-10-01", current: 10.5, previous: 5 },
      { date: "2026-11-02", previousDate: null, current: 0, previous: null },
    ]);
  });
  it("barras proporcionais ao maior; tudo zero não divide por zero", () => {
    expect(barShare([{ won_value: "100.00" }, { won_value: "25.00" }])).toEqual([1, 0.25]);
    expect(barShare([{ won_value: "0.00" }])).toEqual([0]);
  });
  it("link do relatório por tipo de linha", () => {
    const state = parse("pipeline=2");
    const base = "status=won&date_field=closed&date_from=2026-10-23&date_to=2026-11-21&pipeline=2";
    expect(rankingHref("source", { id: 4 }, state)).toBe(`/relatorios?${base}&source=4`);
    expect(rankingHref("campaign", { id: 1, code: "black-friday" }, state)).toBe(`/relatorios?${base}&campaign=black-friday`);
    expect(rankingHref("owner", { id: 7 }, parse("team=3"))).toContain("team=7");
    expect(rankingHref("owner", { id: null }, state)).toBeNull();
    expect(rankingHref("source", { id: null }, state)).toBeNull();
  });
});