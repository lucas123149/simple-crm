import { describe, expect, it } from "vitest";
import { trackVisualViewport } from "./viewport.js";

describe("trackVisualViewport", () => {
  it("publica a altura visível e o deslocamento, e para ao desmontar", () => {
    const vv = Object.assign(new EventTarget(), { height: 500.4, offsetTop: 12 });
    const root = document.createElement("div");
    const stop = trackVisualViewport(root, vv);
    expect(root.style.getPropertyValue("--vvh")).toBe("500px");
    expect(root.style.getPropertyValue("--vv-top")).toBe("12px");
    vv.height = 320;
    vv.dispatchEvent(new Event("resize"));
    expect(root.style.getPropertyValue("--vvh")).toBe("320px");
    stop();
    vv.height = 100;
    vv.dispatchEvent(new Event("resize"));
    expect(root.style.getPropertyValue("--vvh")).toBe("320px");
  });
  it("sem visualViewport não faz nada", () => {
    expect(trackVisualViewport(document.createElement("div"), undefined)).toBeTypeOf("function");
  });
});
