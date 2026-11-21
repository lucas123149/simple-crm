// Marca configurável por variáveis VITE_* (definidas no build). Sem nada definido,
// o app é o "simple-crm". Nenhum nome de empresa fica fixo no código.
const env = import.meta.env;
const clean = (value) => (typeof value === "string" ? value.trim() : "");
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export const brand = {
  /** VITE_APP_NAME: nome exibido no menu, login, título da aba e textos. */
  name: clean(env.VITE_APP_NAME) || "simple-crm",
  /** VITE_APP_LOGO_URL: imagem do logo (ex.: /logo.svg). Vazio = marca padrão. */
  logoUrl: clean(env.VITE_APP_LOGO_URL),
  /** VITE_BRAND_COLOR: cor de marca em hex (#rrggbb). Vazio = índigo padrão. */
  color: HEX.test(clean(env.VITE_BRAND_COLOR)) ? clean(env.VITE_BRAND_COLOR) : "",
  /** VITE_LOGIN_FOOTER: rodapé opcional do painel do login. Vazio = não mostra. */
  loginFooter: clean(env.VITE_LOGIN_FOOTER),
};

/** Aplica nome e cor ao documento. A cor alimenta os tokens (--brand) do index.css. */
export function applyBrand(root = document) {
  root.title = brand.name;
  if (brand.color) root.documentElement.style.setProperty("--brand", brand.color);
}
