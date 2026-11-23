import i18n from "i18next";
import { toast } from "sonner";

/** Falha que vale tentar de novo: sem conexão (status 0) ou erro do servidor (5xx). 4xx é resposta final. */
export const isRetryable = (error) => error?.status === 0 || error?.status >= 500;

/**
 * Avisos no padrão visual do app (ícone e cor semântica vêm do Toaster). `error` aceita
 * `{ retry }`: mostra "Tentar de novo" e deixa o aviso um pouco mais na tela.
 */
export const notify = {
  success: (message, options) => toast.success(message, options),
  info: (message, options) => toast.info(message, options),
  warning: (message, options) => toast.warning(message, options),
  error(message, { retry, duration, ...options } = {}) {
    return toast.error(message, {
      ...options,
      duration: duration ?? (retry ? 9000 : 6000),
      action: retry ? { label: i18n.t("toast.retry", { ns: "common" }), onClick: retry } : options.action,
    });
  },
};