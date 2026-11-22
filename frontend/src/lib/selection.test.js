import { describe, expect, it } from "vitest";
import { MAX_SELECTED, idsParam, pageState, toggleId, togglePage } from "./selection.js";

describe("seleção de linhas", () => {
  it("liga e desliga um id sem mexer no Set original", () => {
    const empty = new Set();
    const { next } = toggleId(empty, 5);
    expect([...next]).toEqual([5]);
    expect(empty.size).toBe(0);
    expect(toggleId(next, 5).next.size).toBe(0);
  });
  it("marca e desmarca a página inteira", () => {
    const { next } = togglePage(new Set([1]), [1, 2, 3], true);
    expect([...next].sort()).toEqual([1, 2, 3]);
    expect([...togglePage(next, [2, 3], false).next]).toEqual([1]);
  });
  it("estado do cabeçalho", () => {
    expect(pageState(new Set(), [1, 2])).toBe("none");
    expect(pageState(new Set([1]), [1, 2])).toBe("some");
    expect(pageState(new Set([1, 2, 9]), [1, 2])).toBe("all");
  });
  it("respeita o limite e avisa", () => {
    const full = new Set(Array.from({ length: MAX_SELECTED }, (_, i) => i + 1));
    expect(toggleId(full, 999_999)).toEqual({ next: full, limited: true });
    expect(toggleId(full, 1).next.size).toBe(MAX_SELECTED - 1); // desmarcar sempre pode
    const page = togglePage(new Set(Array.from({ length: MAX_SELECTED - 1 }, (_, i) => i + 1)), [1000, 1001], true);
    expect(page.next.size).toBe(MAX_SELECTED);
    expect(page.limited).toBe(true);
  });
  it("monta ids= em ordem numérica", () => {
    expect(idsParam(new Set([10, 2, 33]))).toBe("2,10,33");
    expect(idsParam(new Set())).toBe("");
  });
});