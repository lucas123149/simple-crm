import { describe, expect, it } from "vitest";
import { activePeriod, countActive, exportUrl, parseReport, periodRange, reportQuery } from "./reports.js";

const parse = (qs) => parseReport(new URLSearchParams(qs));

describe("parseReport", () => {
  it("lê filtros válidos e usa os padrões", () => {
    const r = parse("status=won&pipeline=2&stage=7&tag=quente&date_field=closed&date_from=2026-11-01&page=3&page_size=100");
    expect(r.filters).toMatchObject({ status: "won", pipeline: "2", stage: "7", tag: "quente", date_field: "closed", date_from: "2026-11-01" });
    expect([r.page, r.pageSize]).toEqual([3, 100]);
    expect(parse("")).toMatchObject({ page: 1, pageSize: 50 });
  });
  it("descarta valores inválidos", () => {
    const r = parse("status=xx&pipeline=abc&date_from=01/11/2026&page=-2&page_size=7&date_field=foo");
    expect(r.filters).toMatchObject({ status: "", pipeline: "", date_from: "", date_field: "" });
    expect([r.page, r.pageSize]).toEqual([1, 50]);
  });
  it("etapa sem funil é ignorada", () => {
    expect(parse("stage=4").filters.stage).toBe("");
  });
});

describe("consultas", () => {
  const f = { ...parse("").filters, status: "open", tag: "a b" };
  it("monta a querystring só com o que tem valor", () => {
    expect(reportQuery(f, 1, 50)).toBe("status=open&tag=a+b");
    expect(reportQuery(f, 2, 25)).toBe("status=open&tag=a+b&page=2&page_size=25");
  });
  it("o link do CSV leva os filtros e nunca a paginação", () => {
    expect(exportUrl(f)).toBe("/api/v1/deals/export/?status=open&tag=a+b");
    expect(exportUrl(parse("").filters)).toBe("/api/v1/deals/export/");
  });
  it("conta filtros ativos sem contar o campo de data", () => {
    expect(countActive(parse("status=won&date_field=closed").filters)).toBe(1);
  });
});

describe("períodos", () => {
  const today = new Date(2026, 10, 21); // 21/11/2026
  it("calcula os atalhos", () => {
    expect(periodRange("thisMonth", today)).toEqual({ date_from: "2026-11-01", date_to: "2026-11-30" });
    expect(periodRange("lastMonth", today)).toEqual({ date_from: "2026-10-01", date_to: "2026-10-31" });
    expect(periodRange("last7", today)).toEqual({ date_from: "2026-11-15", date_to: "2026-11-21" });
    expect(periodRange("last30", today)).toEqual({ date_from: "2026-10-23", date_to: "2026-11-21" });
    expect(periodRange("thisYear", today)).toEqual({ date_from: "2026-01-01", date_to: "2026-12-31" });
  });
  it("vira de ano no mês passado de janeiro", () => {
    expect(periodRange("lastMonth", new Date(2027, 0, 10))).toEqual({ date_from: "2026-12-01", date_to: "2026-12-31" });
  });
  it("reconhece o atalho ativo", () => {
    expect(activePeriod({ date_from: "2026-11-01", date_to: "2026-11-30" }, today)).toBe("thisMonth");
    expect(activePeriod({ date_from: "2026-11-02", date_to: "2026-11-30" }, today)).toBeNull();
  });
});
