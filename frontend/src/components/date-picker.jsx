import { lazy, Suspense, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// O calendário (react-day-picker + locales) só baixa quando o popover abre.
const Calendar = lazy(() => import("@/components/ui/calendar.jsx"));

/** "2026-11-21" -> Date local (sem deslocamento de fuso). */
export function parseIsoDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
}
const pad = (n) => String(n).padStart(2, "0");
export const toIsoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const formatShortDate = (d, lang) => new Intl.DateTimeFormat(lang, { day: "2-digit", month: "2-digit", year: "numeric" }).format(d);

/**
 * Seletor de data (Popover + Calendar). Valor e onChange usam "YYYY-MM-DD" ("" = vazio);
 * o texto do botão segue o idioma da interface (dd/mm/aaaa em pt-BR e es, mm/dd/yyyy em en).
 */
export function DatePicker({ id, value, onChange, min, max, label, className }) {
  const { t, i18n } = useTranslation("relatorios");
  const [open, setOpen] = useState(false);
  const date = parseIsoDate(value);
  const minD = parseIsoDate(min);
  const maxD = parseIsoDate(max);
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={id} type="button" variant="outline" size="sm" aria-label={`${label}: ${date ? formatShortDate(date, i18n.language) : t("filters.chooseDate")}`} className={cn("min-w-0 flex-1 justify-start gap-2 font-normal tabular-nums", !date && "text-muted-foreground")}>
            <CalendarDays aria-hidden="true" />
            <span className="truncate">{date ? formatShortDate(date, i18n.language) : t("filters.pickDate")}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-2">
          <Suspense fallback={<Skeleton className="h-[290px] w-[260px]" />}>
            <Calendar
              selected={date}
              defaultMonth={date || maxD || minD}
              disabled={[...(minD ? [{ before: minD }] : []), ...(maxD ? [{ after: maxD }] : [])]}
              lang={i18n.language}
              labels={{ prev: t("filters.prevMonth"), next: t("filters.nextMonth") }}
              onSelect={(d) => {
                onChange(d ? toIsoDate(d) : "");
                setOpen(false);
              }}
            />
          </Suspense>
        </PopoverContent>
      </Popover>
      {date && (
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`${t("filters.clearDate")} (${label})`} onClick={() => onChange("")}>
          <X />
        </Button>
      )}
    </div>
  );
}
