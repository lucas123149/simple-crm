import { useState } from "react";
import { InputGroupInput } from "@/components/ui/input-group";
import { canonicalMoney } from "@/lib/deal-form.js";
import { formatDecimal } from "@/lib/format.js";

/**
 * Campo de valor: mostra "2.062,50" no idioma ativo, aceita digitação natural e
 * entrega ao rascunho o decimal da API ("2062.50"). Formata ao sair do campo.
 * @param {{value: string, onValueChange: (canonical: string) => void}} props
 */
export function MoneyInput({ value, onValueChange, ...props }) {
  const [text, setText] = useState(() => formatDecimal(value));
  const [synced, setSynced] = useState(value);

  // O rascunho mudou por fora (ex.: recarregou o negócio): reformata. Mudou por aqui: mantém o que a pessoa digitou.
  if (value !== synced) {
    setSynced(value);
    if (canonicalMoney(text) !== value) setText(formatDecimal(value));
  }

  return (
    <InputGroupInput
      {...props}
      inputMode="decimal"
      autoComplete="off"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const canonical = canonicalMoney(e.target.value);
        setSynced(canonical);
        onValueChange(canonical);
      }}
      onFocus={(e) => e.target.select()}
      onBlur={() => setText(formatDecimal(canonicalMoney(text)))}
    />
  );
}
