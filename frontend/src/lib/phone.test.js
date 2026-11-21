import { describe, expect, it } from "vitest";
import { isValidPhone, normalizePhone } from "./phone.js";

describe("telefone", () => {
  it("monta +DDI+número a partir da digitação nacional", () => {
    expect(normalizePhone("11999990000", "55")).toBe("+5511999990000");
    expect(normalizePhone("(11) 99999-0000", "55")).toBe("+5511999990000");
    expect(normalizePhone("011 99999-0000", "55")).toBe("+5511999990000");
    expect(normalizePhone("4155552671", "1")).toBe("+14155552671");
  });
  it("respeita o + e o DDI já digitado", () => {
    expect(normalizePhone("+55 (11) 99999-0000", "55")).toBe("+5511999990000");
    expect(normalizePhone("+1 415 555 2671", "55")).toBe("+14155552671");
    expect(normalizePhone("5511999990000", "55")).toBe("+5511999990000");
  });
  it("vazio continua vazio", () => {
    expect(normalizePhone("", "55")).toBe("");
    expect(normalizePhone("  abc ", "55")).toBe("");
  });
  it("valida E.164 (8 a 15 dígitos, sem zero após o +)", () => {
    expect(isValidPhone("+5511999990000")).toBe(true);
    expect(isValidPhone("")).toBe(true);
    expect(isValidPhone("+55119")).toBe(false);
    expect(isValidPhone("+0123456789")).toBe(false);
    expect(isValidPhone("+1234567890123456")).toBe(false);
  });
});
