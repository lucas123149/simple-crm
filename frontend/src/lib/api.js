// Cliente da API do Django por sessão + CSRF (docs/frontend-contract.md §3).
// Sempre same-origin; X-CSRFToken lido do cookie a cada chamada (o Django gira
// o token no login, então nunca guardamos o valor).

/** @typedef {import("@/lib/types.js").Me} Me */
/** @typedef {import("@/lib/types.js").ApiErrorData} ApiErrorData */

import i18n from "i18next";

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

export function readCookie(name, cookieString = globalThis.document?.cookie ?? "") {
  const prefix = `${name}=`;
  const found = cookieString
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(prefix));
  return found ? decodeURIComponent(found.slice(prefix.length)) : null;
}

export function buildRequest(method = "GET", body, cookieString) {
  const headers = { Accept: "application/json", "Accept-Language": i18n.language || "pt-BR" };
  const init = { method, headers, credentials: "same-origin" };
  if (!SAFE_METHODS.includes(method)) {
    const csrf = readCookie("csrftoken", cookieString);
    if (csrf) headers["X-CSRFToken"] = csrf;
  }
  if (body instanceof FormData) {
    init.body = body; // multipart: o navegador define o boundary
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  return init;
}

const KNOWN_STATUS = [401, 403, 404, 409];

export class ApiError extends Error {
  /**
   * @param {number} status
   * @param {ApiErrorData|null} data
   * @param {"csrf"|"network"} [code]  mensagem local (traduzida) quando o servidor não mandou `detail`
   */
  constructor(status, data, code) {
    const detail = typeof data?.detail === "string" ? data.detail : null;
    const key = code ?? (KNOWN_STATUS.includes(status) ? String(status) : "generic");
    super(detail || i18n.t(`errors.${key}`, { ns: "common", status }));
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    this.code = code ?? null;
  }

/** Erros 400 por campo: `{campo: "mensagem"}` (várias mensagens viram uma frase). */
  get fieldErrors() {
    if (!this.data || typeof this.data !== "object") return {};
    return Object.fromEntries(
      Object.entries(this.data)
        .filter(([key]) => key !== "detail")
        .map(([key, value]) => [key, Array.isArray(value) ? value.join(" ") : String(value)]),
    );
  }
}

let onUnauthorized = () => {};
/** O app registra aqui o que fazer num 401 (limpar a sessão e ir ao login). */
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

async function parse(resp) {
  if (resp.status === 204) return { data: null, isJson: true };
  const text = await resp.text();
  try {
    return { data: text ? JSON.parse(text) : null, isJson: true };
  } catch {
    return { data: null, isJson: false }; // HTML (ex.: 403 de CSRF no login)
  }
}

/**
 * @param {string} path  relativo a /api/v1, ex.: "/me/"
 * @param {{method?: string, body?: unknown, handle401?: boolean}} [options]
 */
export async function api(path, { method = "GET", body, handle401 = true } = {}) {
  const send = () =>
    fetch(`/api/v1${path}`, buildRequest(method, body)).catch(() => {
      throw new ApiError(0, null, "network");
    });
  let resp = await send();
  let parsed = await parse(resp);

  // 403 em HTML = falha de CSRF antes de chegar à API: renova o cookie e repete uma vez.
  if (resp.status === 403 && !parsed.isJson && !SAFE_METHODS.includes(method)) {
    await fetch("/api/v1/auth/csrf/", buildRequest("GET"));
    resp = await send();
    parsed = await parse(resp);
  }

  if (!resp.ok) {
    if (resp.status === 401 && handle401) onUnauthorized();
    throw new ApiError(resp.status, parsed.data, resp.status === 403 && !parsed.isJson ? "csrf" : undefined);
  }
  return parsed.data;
}

export const ensureCsrf = () => api("/auth/csrf/");
/** @returns {Promise<Me>} */
export const getMe = () => api("/me/", { handle401: false });
/** @returns {Promise<Me>} */
export const login = (username, password) => api("/auth/login/", { method: "POST", body: { username, password } });
export const logout = () => api("/auth/logout/", { method: "POST" });
/** Marca o tour como visto/não visto (PATCH /me/ {tour_seen}). Responde o usuário completo. @returns {Promise<Me>} */
export const setTourSeen = (seen) => api("/me/", { method: "PATCH", body: { tour_seen: !!seen } });
