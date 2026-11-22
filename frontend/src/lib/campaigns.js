// Campanhas = atribuição de lead (de onde veio). Funções puras, testadas em campaigns.test.js.

/** Nome -> código aceito pela API: minúsculas, números e hífens ("Natal 2026!" -> "natal-2026"). */
export function slugify(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

const todayIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "live" | "inactive" | "scheduled" | "expired" | "exhausted" (a captura pública recusa tudo menos "live"). */
export function campaignStatus(c, today = new Date()) {
  const now = todayIso(today);
  if (!c.active) return "inactive";
  if (c.valid_from && c.valid_from > now) return "scheduled";
  if (c.valid_until && c.valid_until < now) return "expired";
  if (c.max_uses !== null && c.max_uses !== undefined && c.leads >= c.max_uses) return "exhausted";
  return "live";
}

/** Link rastreável: a URL da landing page com `?campaign=<código>`. Vazio se a URL não for http(s). */
export function campaignLink(landingUrl, code) {
  try {
    const url = new URL(String(landingUrl ?? "").trim());
    if (!/^https?:$/.test(url.protocol)) return "";
    url.searchParams.set("campaign", code);
    return url.toString();
  } catch {
    return "";
  }
}

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

/**
 * Formulário HTML para colar na landing page: conta a visita ao abrir e envia o lead
 * (com o campo-isca `website` escondido). `apiBase` é a origem que serve /api/v1.
 * @param {{apiBase: string, code: string, labels: Record<"name"|"phone"|"email"|"message"|"send"|"thanks"|"error", string>}} p
 */
export function leadSnippet({ apiBase, code, labels }) {
  const api = `${apiBase.replace(/\/$/, "")}/api/v1/public`;
  return `<form id="lead-form">
  <input name="name" placeholder="${escapeHtml(labels.name)}" required>
  <input name="phone" type="tel" placeholder="${escapeHtml(labels.phone)}">
  <input name="email" type="email" placeholder="${escapeHtml(labels.email)}">
  <textarea name="message" maxlength="2000" placeholder="${escapeHtml(labels.message)}"></textarea>
  <!-- isca anti-robô: deixe escondido e vazio -->
  <input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">
  <button type="submit">${escapeHtml(labels.send)}</button>
  <p id="lead-status" role="status"></p>
</form>
<script>
  var API = ${JSON.stringify(api)}, CAMPAIGN = ${JSON.stringify(code)};
  fetch(API + "/campaigns/" + CAMPAIGN + "/visit/", { method: "POST" });
  document.getElementById("lead-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var form = event.target, body = { campaign: CAMPAIGN };
    new FormData(form).forEach(function (value, key) { body[key] = value; });
    fetch(API + "/leads/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (resp) {
        document.getElementById("lead-status").textContent = resp.ok ? ${JSON.stringify(labels.thanks)} : ${JSON.stringify(labels.error)};
        if (resp.ok) form.reset();
      });
  });
</script>`;
}