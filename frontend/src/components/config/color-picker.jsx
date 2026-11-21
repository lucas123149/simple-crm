import { Check } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { PALETTE, normalizeHex, readableOn } from "@/lib/config.js";
import { cn } from "@/lib/utils";

/** Paleta + campo hex. Entrega sempre "#rrggbb" válido; digitação incompleta fica só no campo. */
export function ColorPicker({ id, value, onChange, label }) {
  const { t } = useTranslation("config");
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  const hintId = useId();
  if (value !== synced) {
    setSynced(value);
    if (normalizeHex(text) !== value) setText(value);
  }
  const valid = normalizeHex(text) !== null;

  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {PALETTE.map((color) => {
          const selected = value === color;
          return (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={color}
              onClick={() => onChange(color)}
              className={cn("grid size-7 place-items-center rounded-full coarse:size-11 ring-offset-2 ring-offset-background outline-none focus-visible:ring-2 focus-visible:ring-ring", selected && "ring-2 ring-foreground/60")}
              style={{ backgroundColor: color, color: readableOn(color) }}
            >
              {selected && <Check className="size-4" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <span className="size-9 shrink-0 rounded-md border" style={{ backgroundColor: normalizeHex(text) ?? value }} aria-hidden="true" />
        <Input
          id={id}
          value={text}
          maxLength={7}
          spellCheck={false}
          autoCapitalize="off"
          className="w-32 font-mono"
          aria-invalid={!valid || undefined}
          aria-describedby={valid ? undefined : hintId}
          onChange={(e) => {
            setText(e.target.value);
            const hex = normalizeHex(e.target.value);
            if (hex) {
              setSynced(hex);
              onChange(hex);
            }
          }}
          onBlur={() => setText(normalizeHex(text) ?? value)}
        />
        {!valid && (
          <p id={hintId} className="text-xs text-destructive">
            {t("color.invalid")}
          </p>
        )}
      </div>
    </div>
  );
}
