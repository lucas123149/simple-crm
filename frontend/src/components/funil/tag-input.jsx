import { X } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { TagChip } from "@/components/funil/deal-card";
import { cn } from "@/lib/utils";

/** Tags por nome: escolhe uma existente ou cria uma nova digitando (Enter ou vírgula). */
export function TagInput({ id, value, onChange, suggestions = [], colors = {}, disabled, invalid }) {
  const { t } = useTranslation("funil");
  const [text, setText] = useState("");
  const listId = useId();
  const norm = (s) => s.trim().toLowerCase();

  const add = (raw) => {
    const name = raw.trim().replace(/,$/, "").trim();
    if (!name || value.some((v) => norm(v) === norm(name))) return setText("");
    const existing = suggestions.find((s) => norm(s.name) === norm(name));
    onChange([...value, existing ? existing.name : name]);
    setText("");
  };
  const remove = (name) => onChange(value.filter((v) => v !== name));
  const available = suggestions.filter((s) => !value.includes(s.name) && norm(s.name).includes(norm(text)));
  const isNew = text.trim() && !suggestions.some((s) => norm(s.name) === norm(text));

  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          "flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent px-2 py-1.5 focus-within:ring-[3px] focus-within:ring-ring/50",
          invalid && "border-destructive",
          disabled && "opacity-60",
        )}
      >
        {value.map((name) => (
          <span key={name} className="inline-flex items-center gap-0.5">
            <TagChip name={name} color={colors[name]} />
            {!disabled && (
              <button type="button" className="touch-halo rounded-full p-0.5 text-muted-foreground hover:text-foreground" aria-label={t("deal.removeTag", { name })} onClick={() => remove(name)}>
                <X className="size-3" />
              </button>
            )}
          </span>
        ))}
        {!disabled && (
          <input
            id={id}
            value={text}
            onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setText(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add(text);
              } else if (e.key === "Backspace" && !text && value.length) remove(value[value.length - 1]);
            }}
            onBlur={() => text.trim() && add(text)}
            placeholder={value.length ? "" : t("deal.tagsPlaceholder")}
            className="min-w-24 flex-1 bg-transparent text-base outline-none md:text-sm coarse:text-base placeholder:text-muted-foreground"
            aria-describedby={listId}
            autoComplete="off"
          />
        )}
      </div>
      {!disabled && (available.length > 0 || isNew) && (
        <div id={listId} className="flex flex-wrap items-center gap-1.5">
          {available.slice(0, 8).map((s) => (
            <button key={s.id} type="button" className="rounded-full focus-visible:ring-2 focus-visible:ring-ring" onClick={() => add(s.name)}>
              <TagChip name={s.name} color={s.color} className="hover:bg-accent" />
            </button>
          ))}
          {isNew && <span className="text-xs text-muted-foreground">{t("deal.tagsCreate", { name: text.trim() })}</span>}
        </div>
      )}
    </div>
  );
}
