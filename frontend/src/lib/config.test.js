import { describe, expect, it } from "vitest";
import { applyOrder, deliveryQuery, moveItem, nextOrder, normalizeHex, readableOn, reorderPatches, validateWebhookUrl } from "./config.js";

const stages = [
  { id: 1, order: 0 },
  { id: 2, order: 1 },
  { id: 3, order: 2 },
];

describe("configurações", () => {
  it("normaliza cores hex", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("16a34a")).toBe("#16a34a");
    expect(normalizeHex("azul")).toBeNull();
    expect(normalizeHex("#12345")).toBeNull();
  });
  it("escolhe texto legível sobre a cor", () => {
    expect(readableOn("#ffffff")).toBe("#111827");
    expect(readableOn("#000000")).toBe("#ffffff");
    expect(readableOn("#16a34a")).toBe("#111827"); // verde médio: o texto escuro tem mais contraste
    expect(readableOn("#2563eb")).toBe("#ffffff");
  });
  it("move itens e calcula só os PATCH necessários", () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 1, 1)).toEqual([1, 2, 3]);
    expect(reorderPatches(stages, [2, 1, 3])).toEqual([{ id: 2, order: 0 }, { id: 1, order: 1 }]);
    expect(reorderPatches(stages, [1, 2, 3])).toEqual([]);
    expect(applyOrder(stages, [3, 1, 2]).map((s) => [s.id, s.order])).toEqual([[3, 0], [1, 1], [2, 2]]);
    expect(nextOrder(stages)).toBe(3);
    expect(nextOrder([])).toBe(0);
  });
  it("valida URL de webhook e monta o filtro de entregas", () => {
    expect(validateWebhookUrl("http://example.invalid/hook")).toBe(true);
    expect(validateWebhookUrl("ftp://x.com")).toBe(false);
    expect(validateWebhookUrl("exemplo")).toBe(false);
    expect(deliveryQuery({ endpoint: "3", success: "false" })).toBe("endpoint=3&success=false");
    expect(deliveryQuery({ endpoint: "", success: "all" })).toBe("");
  });
});
