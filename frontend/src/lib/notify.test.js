import { describe, expect, it } from "vitest";
import { isRetryable } from "./notify.js";

describe("isRetryable", () => {
  it("só rede e 5xx merecem 'Tentar de novo'", () => {
    expect(isRetryable({ status: 0 })).toBe(true);
    expect(isRetryable({ status: 500 })).toBe(true);
    expect(isRetryable({ status: 503 })).toBe(true);
    expect(isRetryable({ status: 400 })).toBe(false);
    expect(isRetryable({ status: 403 })).toBe(false);
    expect(isRetryable(null)).toBe(false);
  });
});