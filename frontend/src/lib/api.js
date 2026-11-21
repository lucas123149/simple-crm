// Cliente da API do Django por sessão + CSRF (docs/frontend-contract.md §3).
// Sempre same-origin; X-CSRFToken lido do cookie a cada chamada (o Django gira
// o token no login, então nunca guardamos o valor).

/** @typedef {import("@/lib/types.js").Me} Me */
/** @typedef {import("@/lib/types.js").ApiErrorData} ApiErrorData */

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
  const headers = { Accept: "application/json" };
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

const CSRF_MESSAGE = "Sua sessão de segurança expirou. Tente de novo.";
const GENERIC_MESSAGES = {
  401: "Faça login para continuar.",
  403: "Você não tem permissão para esta operação.",
  404: "Não encontramos o que você procurou.",
  409: "Esta operação conflita com o estado atual.",
};

export class ApiError extends Error {
  /**
   * @param {number} status
   * @param {ApiErrorData|null} data
   * @param {string} [fallback]
   */
  constructor(status, data, fallback) {
    const detail = typeof data?.detail === "string" ? data.detail : null;
    super(detail || fallback || GENERIC_MESSAGES[status] || `Erro inesperado (${status}).`);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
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
  const send = () => fetch(`/api/v1${path}`, buildRequest(method, body));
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
    const fallback = resp.status === 403 && !parsed.isJson ? CSRF_MESSAGE : undefined;
    throw new ApiError(resp.status, parsed.data, fallback);
  }
  return parsed.data;
}

export const ensureCsrf = () => api("/auth/csrf/");
/** @returns {Promise<Me>} */
export const getMe = () => api("/me/", { handle401: false });
/** @returns {Promise<Me>} */
export const login = (username, password) => api("/auth/login/", { method: "POST", body: { username, password } });
export const logout = () => api("/auth/logout/", { method: "POST" });
