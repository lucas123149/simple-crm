// Cliente mínimo da API do Django por sessão + CSRF (mesmo padrão do HUB:
// cookies da sessão e header X-CSRFToken em métodos que alteram dados).

export function readCookie(name, cookieString = globalThis.document?.cookie ?? "") {
  const prefix = `${name}=`;
  const found = cookieString.split(";").map((c) => c.trim()).find((c) => c.startsWith(prefix));
  return found ? decodeURIComponent(found.slice(prefix.length)) : null;
}

const SAFE = ["GET", "HEAD", "OPTIONS"];

export function buildRequest(method = "GET", body, cookieString) {
  const headers = { Accept: "application/json" };
  const init = { method, headers, credentials: "same-origin" };
  if (!SAFE.includes(method)) {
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

export class ApiError extends Error {
  constructor(status, data) {
    super(data?.detail || `Erro ${status}`);
    this.status = status;
    this.data = data;
  }
}

export async function api(path, { method = "GET", body } = {}) {
  const resp = await fetch(`/api/v1${path}`, buildRequest(method, body));
  const data = resp.status === 204 ? null : await resp.json().catch(() => null);
  if (!resp.ok) throw new ApiError(resp.status, data);
  return data;
}

export const ensureCsrf = () => api("/auth/csrf/");
export const getMe = () => api("/me/");
export const login = (username, password) => api("/auth/login/", { method: "POST", body: { username, password } });
export const logout = () => api("/auth/logout/", { method: "POST" });
