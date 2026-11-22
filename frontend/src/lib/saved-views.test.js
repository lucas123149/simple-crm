import { describe, expect, it } from "vitest";
import { activeView, applyViewOrder, boardQuery, canSaveView, cleanName, moveId, normalizeQuery, parseBoardQuery, positionPatches, sameQuery } from "./saved-views.js";

const views = [
  { id: 1, name: "A", scope: "board", query: "pipeline=1&tag=quente", position: 0 },
  { id: 2, name: "B", scope: "board", query: "pipeline=1&search=fibra", position: 1 },
  { id: 3, name: "C", scope: "board", query: "pipeline=2", position: 2 },
];

describe("filtros salvos", () => {
  it("normaliza a query (ordem, vazios e '?')", () => {
    expect(normalizeQuery("?tag=quente&pipeline=1&x=")).toBe("pipeline=1&tag=quente");
    expect(sameQuery("tag=quente&pipeline=1", "?pipeline=1&tag=quente")).toBe(true);
    expect(sameQuery("pipeline=1", "pipeline=2")).toBe(false);
  });
  it("monta e lê a query do quadro", () => {
    expect(boardQuery({ pipeline: 1, tag: "quente", search: "  fibra " })).toBe("pipeline=1&search=fibra&tag=quente");
    expect(boardQuery({ pipeline: 3, tag: "", search: "" })).toBe("pipeline=3");
    expect(parseBoardQuery("pipeline=1&tag=quente")).toEqual({ pipeline: "1", tag: "quente", search: "" });
    expect(parseBoardQuery("pipeline=abc")).toEqual({ pipeline: "", tag: "", search: "" });
  });
  it("acha a vista ativa e só deixa salvar o que é novo e filtrado", () => {
    expect(activeView(views, "tag=quente&pipeline=1")?.id).toBe(1);
    expect(activeView(views, "pipeline=9")).toBeUndefined();
    expect(canSaveView({ hasFilters: true, query: "pipeline=1&tag=frio", views })).toBe(true);
    expect(canSaveView({ hasFilters: true, query: "pipeline=1&tag=quente", views })).toBe(false);
    expect(canSaveView({ hasFilters: false, query: "pipeline=1", views: [] })).toBe(false);
  });
  it("reordena e só manda PATCH de quem mudou", () => {
    expect(moveId(views, 3, -1)).toEqual([1, 3, 2]);
    expect(moveId(views, 1, -1)).toEqual([1, 2, 3]);
    expect(moveId(views, 3, 1)).toEqual([1, 2, 3]);
    expect(positionPatches(views, [1, 3, 2])).toEqual([{ id: 3, position: 1 }, { id: 2, position: 2 }]);
    expect(positionPatches(views, [1, 2, 3])).toEqual([]);
    expect(applyViewOrder(views, [3, 1, 2]).map((v) => [v.id, v.position])).toEqual([[3, 0], [1, 1], [2, 2]]);
  });
  it("limpa o nome", () => {
    expect(cleanName("  Quentes   da  semana ")).toBe("Quentes da semana");
    expect(cleanName("x".repeat(100))).toHaveLength(60);
    expect(cleanName("   ")).toBe("");
  });
});