// Números, moeda e datas via Intl, no idioma ativo. A moeda vem de config/app.js.
import i18n from "i18next";
import { app } from "@/config/app.js";

const locale = () => i18n.resolvedLanguage || i18n.language || "pt-BR";

export function formatMoney(value, { currency = app.currency, compact = false } = {}) {
  const amount = Number(value);
  return new Intl.NumberFormat(locale(), {
    style: "currency",
    currency,
    ...(compact && Math.abs(amount) >= 1_000_000 ? { notation: "compact", maximumFractionDigits: 1 } : {}),
  }).format(Number.isFinite(amount) ? amount : 0);
}

export const formatNumber = (value) => new Intl.NumberFormat(locale()).format(value);

export function formatDateTime(iso) {
  if (!iso) return "";
  return new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

/** "há 3 horas", "ontem"... */
export function formatRelative(iso, now = Date.now()) {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: "auto" });
  const steps = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["day", 86_400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of steps) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(seconds, "second");
}

/** Símbolo da moeda configurada no idioma ativo (ex.: "R$", "$", "€"). */
export function currencySymbol(currency = app.currency) {
  return new Intl.NumberFormat(locale(), { style: "currency", currency }).formatToParts(0).find((p) => p.type === "currency")?.value ?? currency;
}
