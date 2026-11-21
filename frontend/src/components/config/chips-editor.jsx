import { X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

/** Editor de opções em chips: Enter ou vírgula adiciona; Backspace no campo vazio tira a última. */
export function ChipsEditor({ id, value, onChange, invalid, describedBy, placeholder }) {
  const { t } = useTranslation("config");
  const [text, setText] = useState("");

  function add(raw) {
    const name = raw.trim().replace(/,$/, "").trim();
    setText("");
    if (!name || value.some((v) => v.toLowerCase() === name.toLowerCase())) return;
    onChange([...value, name]);
  }

  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={t("chips.list")}>
          {value.map((option) => (
            <li key={option}>
              <Badge variant="secondary" className="gap-1 pr-1 text-sm font-normal">
                {option}
                <button type="button" className="touch-halo grid size-5 place-items-center rounded-full hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring" aria-label={t("chips.remove", { name: option })} onClick={() => onChange(value.filter((v) => v !== option))}>
                  <X className="size-3" aria-hidden="true" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <Input
        id={id}
        value={text}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setText(e.target.value))}
        onBlur={() => text.trim() && add(text)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(text);
          } else if (e.key === "Backspace" && !text && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
      />
    </div>
  );
}
