import { Copy, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";

/** Copia para a área de transferência (com plano B para páginas sem clipboard API). */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = Object.assign(document.createElement("textarea"), { value: text });
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

/** Valor só leitura (segredo HMAC): oculto por padrão, com mostrar e copiar. */
export function SecretField({ id, value, label }) {
  const { t } = useTranslation("config");
  const [shown, setShown] = useState(false);
  return (
    <InputGroup>
      <InputGroupInput id={id} readOnly aria-label={label} type={shown ? "text" : "password"} value={value} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
      <InputGroupAddon align="inline-end">
        <InputGroupButton size="icon-xs" aria-label={shown ? t("secret.hide") : t("secret.show")} aria-pressed={shown} onClick={() => setShown((v) => !v)}>
          {shown ? <EyeOff /> : <Eye />}
        </InputGroupButton>
        <InputGroupButton
          size="icon-xs"
          aria-label={t("secret.copy")}
          onClick={async () => {
            const ok = await copyText(value);
            toast[ok ? "success" : "error"](t(ok ? "secret.copied" : "secret.copyFailed"));
          }}
        >
          <Copy />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}
