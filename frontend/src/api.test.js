import { describe, expect, it } from "vitest";
import { buildRequest, readCookie } from "./api.js";

describe("api", () => {
  it("lê o cookie csrftoken", () => {
    expect(readCookie("csrftoken", "sessionid=abc; csrftoken=xyz%3D")).toBe("xyz=");
    expect(readCookie("csrftoken", "sessionid=abc")).toBeNull();
  });

  it("envia X-CSRFToken só em métodos que alteram dados", () => {
    const cookies = "csrftoken=tok";
    expect(buildRequest("GET", undefined, cookies).headers["X-CSRFToken"]).toBeUndefined();
    const post = buildRequest("POST", { a: 1 }, cookies);
    expect(post.headers["X-CSRFToken"]).toBe("tok");
    expect(post.headers["Content-Type"]).toBe("application/json");
    expect(post.credentials).toBe("same-origin");
    expect(post.body).toBe('{"a":1}');
  });
});
