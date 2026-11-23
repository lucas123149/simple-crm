import { describe, expect, it } from "vitest";
import { historyDelta } from "./leave-guard.js";

describe("historyDelta", () => {
  it("diferença entre as entradas do histórico", () => {
    expect(historyDelta(5, { idx: 4 })).toBe(-1);
    expect(historyDelta(5, { idx: 7 })).toBe(2);
  });
  it("sem idx assume um passo para trás", () => {
    expect(historyDelta(undefined, { idx: 1 })).toBe(-1);
    expect(historyDelta(3, null)).toBe(-1);
  });
});