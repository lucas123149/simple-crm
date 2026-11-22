import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import resourcesToBackend from "i18next-resources-to-backend";
import { initReactI18next } from "react-i18next";

export const LANGUAGES = [
  { code: "pt-BR", label: "Português (Brasil)" },
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
];
export const DEFAULT_LANGUAGE = "pt-BR";
export const LANGUAGE_STORAGE_KEY = "simple-crm-lang";
const CODES = LANGUAGES.map((l) => l.code);

/** "pt", "pt-PT" -> "pt-BR"; "en-US" -> "en"; "es-MX" -> "es"; o resto cai no padrão. */
export function normalizeLanguage(raw) {
  const base = String(raw ?? "").toLowerCase();
  if (CODES.includes(raw)) return raw;
  if (base.startsWith("pt")) return "pt-BR";
  if (base.startsWith("es")) return "es";
  if (base.startsWith("en")) return "en";
  return DEFAULT_LANGUAGE;
}

// Cada idioma/namespace vira um chunk: só o idioma ativo (e o padrão, de reserva) é baixado.
const NAMESPACES = ["common", "auth", "funil", "perfil", "config"]; // "relatorios", "dashboard", "ia" e "tour" entram sob demanda

export const i18nReady = i18n
  .use(LanguageDetector)
  .use(resourcesToBackend((lng, ns) => import(`../locales/${lng}/${ns}.json`)))
  .use(initReactI18next)
  .init({
    supportedLngs: CODES,
    fallbackLng: DEFAULT_LANGUAGE,
    load: "currentOnly",
    ns: NAMESPACES,
    defaultNS: "common",
    // Primeiro acesso: idioma do navegador. A escolha manual é gravada por setLanguage().
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: [],
      convertDetectedLanguage: normalizeLanguage,
    },
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  })
  .then(() => {
    document.documentElement.lang = i18n.resolvedLanguage;
  });

i18n.on("languageChanged", (lng) => {
  document.documentElement.lang = lng;
});

export async function setLanguage(code) {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
  await i18n.changeLanguage(code);
}

export default i18n;

/**
 * `default_locale` do servidor é só uma sugestão: vale para quem não escolheu idioma
 * e cujo navegador não fala nenhum dos idiomas suportados.
 */
export async function applyDefaultLocale(code) {
  if (!code || localStorage.getItem(LANGUAGE_STORAGE_KEY)) return;
  const wanted = normalizeLanguage(code);
  const browserKnown = (navigator.languages?.length ? navigator.languages : [navigator.language]).some((l) => /^(pt|en|es)/i.test(l ?? ""));
  if (!browserKnown && wanted !== i18n.resolvedLanguage) await i18n.changeLanguage(wanted);
}
