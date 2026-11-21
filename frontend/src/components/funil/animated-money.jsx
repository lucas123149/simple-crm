import { formatMoney } from "@/lib/format.js";
import { useTween } from "@/lib/use-tween.js";

/** Valor em moeda com números tabulares que "rolam" até o novo total. */
export function AnimatedMoney({ value, className, compact = true }) {
  const shown = useTween(value);
  return (
    <span className={className} style={{ fontVariantNumeric: "tabular-nums" }} title={formatMoney(value)}>
      {formatMoney(shown, { compact })}
    </span>
  );
}
