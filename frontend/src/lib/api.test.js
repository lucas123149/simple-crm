import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, buildRequest, readCookie, setUnauthorizedHandler } from "./api.js";

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const html = (status) => new Response("<h1>Forbidden</h1>", { status, headers: { "Content-Type": "text/html" } });

afterEach(() => {
  vi.unstubAllGlobals();
  setUnauthorizedHandler(() => {});
  document.cookie = "csrftoken=; max-age=0";
});

describe("request", () => {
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

describe("api()", () => {
  it("relê o cookie a cada chamada (o Django gira o token no login)", async () => {
    const fetchMock = vi.fn(async () => json(200, {}));
    vi.stubGlobal("fetch", fetchMock);
    document.cookie = "csrftoken=um";
    await api("/x/", { method: "POST", body: {} });
    document.cookie = "csrftoken=dois";
    await api("/x/", { method: "POST", body: {} });
    expect(fetchMock.mock.calls.map(([, init]) => init.headers["X-CSRFToken"])).toEqual(["um", "dois"]);
  });

  it("devolve null em 204", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    await expect(api("/auth/logout/", { method: "POST" })).resolves.toBeNull();
  });

  it("expõe erros 400 por campo e a mensagem geral", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(400, { current_password: ["Senha atual incorreta."] })));
    const error = await api("/me/email/", { method: "POST", body: {} }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.fieldErrors).toEqual({ current_password: "Senha atual incorreta." });

    vi.stubGlobal("fetch", vi.fn(async () => json(400, { detail: "Usuário ou senha inválidos." })));
    const login = await api("/auth/login/", { method: "POST", body: {} }).catch((e) => e);
    expect(login.message).toBe("Usuário ou senha inválidos.");
    expect(login.fieldErrors).toEqual({});
  });

  it("em 403 HTML renova o CSRF e repete a escrita uma vez", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(html(403))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(api("/auth/login/", { method: "POST", body: {} })).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/v1/auth/login/",
      "/api/v1/auth/csrf/",
      "/api/v1/auth/login/",
    ]);
  });

  it("403 HTML persistente vira erro legível, sem quebrar o parse", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => html(403)));
    const error = await api("/auth/login/", { method: "POST", body: {} }).catch((e) => e);
    expect(error.status).toBe(403);
    expect(error.code).toBe("csrf");
  });

  it("403 JSON de papel não é repetido", async () => {
    const fetchMock = vi.fn(async () => json(403, { detail: "Seu usuário não tem o papel necessário para esta operação." }));
    vi.stubGlobal("fetch", fetchMock);
    const error = await api("/tags/", { method: "POST", body: {} }).catch((e) => e);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(error.message).toMatch(/papel necessário/);
  });

  it("401 chama o handler de sessão, exceto quando pedido", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    vi.stubGlobal("fetch", vi.fn(async () => json(401, { detail: "As credenciais de autenticação não foram fornecidas." })));
    await api("/deals/").catch(() => {});
    expect(handler).toHaveBeenCalledTimes(1);
    await api("/me/", { handle401: false }).catch(() => {});
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe("api() sem rede", () => {
  it("erro de rede vira ApiError com código network", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    const error = await api("/deals/").catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe("network");
  });

  it("manda o idioma ativo em Accept-Language", () => {
    expect(buildRequest("GET").headers["Accept-Language"]).toBeTruthy();
  });
});
