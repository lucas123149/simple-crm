import { FilterX, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DatePicker } from "@/components/date-picker.jsx";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DASH_PERIODS, DEFAULT_DASH_PERIOD, activeDashPeriod, dashRange } from "@/lib/dashboard.js";

const ALL = "__all";

function Pick({ id, label, value, onChange, options, placeholder }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? "" : v)}>
        <SelectTrigger id={id} className="w-full" size="sm">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{placeholder}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

const shortDate = (iso, lang) => new Date(`${iso}T12:00:00`).toLocaleDateString(lang, { day: "numeric", month: "short" });

/** Campos De/Até/Funil/Equipe. O mesmo bloco serve ao desktop (inline) e ao Sheet do celular (ids com prefixo). */
function Fields({ state, pipelines, teams, onChange, prefix = "d", className }) {
  const { t } = useTranslation("dashboard");
  return (
    <div className={className}>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${prefix}-from`} className="text-xs text-muted-foreground">{t("filters.from")}</Label>
        <DatePicker id={`${prefix}-from`} label={t("filters.from")} className="w-full" value={state.date_from} max={state.date_to} onChange={(v) => v && onChange({ date_from: v })} />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${prefix}-to`} className="text-xs text-muted-foreground">{t("filters.to")}</Label>
        <DatePicker id={`${prefix}-to`} label={t("filters.to")} className="w-full" value={state.date_to} min={state.date_from} onChange={(v) => v && onChange({ date_to: v })} />
      </div>
      <Pick id={`${prefix}-pipeline`} label={t("filters.pipeline")} placeholder={t("filters.allPipelines")} value={state.pipeline} onChange={(v) => onChange({ pipeline: v })} options={pipelines.map((p) => ({ value: String(p.id), label: p.name }))} />
      {teams.length > 0 && (
        <Pick id={`${prefix}-team`} label={t("filters.team")} placeholder={t("filters.allTeams")} value={state.team} onChange={(v) => onChange({ team: v })} options={teams.map((u) => ({ value: String(u.id), label: t("filters.teamOf", { name: u.name }) }))} />
      )}
    </div>
  );
}

/** Período (atalhos + De/Até), funil e equipe. Tudo vai direto para a URL. */
export function DashboardFilters({ state, pipelines, teams, onChange }) {
  const { t, i18n } = useTranslation("dashboard");
  const [open, setOpen] = useState(false);
  const period = activeDashPeriod(state);
  const customized = period !== DEFAULT_DASH_PERIOD || state.pipeline || state.team;
  const reset = () => onChange({ ...dashRange(DEFAULT_DASH_PERIOD), pipeline: "", team: "" });
  // Fora do padrão além do que os atalhos já mostram: datas livres, funil, equipe.
  const extra = (period ? 0 : 1) + (state.pipeline ? 1 : 0) + (state.team ? 1 : 0);
  const pipelineName = pipelines.find((p) => String(p.id) === String(state.pipeline))?.name;
  const summary = [`${shortDate(state.date_from, i18n.language)} – ${shortDate(state.date_to, i18n.language)}`, pipelineName].filter(Boolean).join(" · ");
  const shortcuts = DASH_PERIODS.map((p) => (
    <Button key={p} type="button" size="sm" variant={period === p ? "secondary" : "outline"} aria-pressed={period === p} onClick={() => onChange(dashRange(p))}>
      {t(`periods.${p}`)}
    </Button>
  ));
  return (
    <section aria-label={t("filters.label")} className="flex flex-col gap-3 rounded-xl border bg-card p-3 @lg:p-4">
      {/* Celular: atalhos numa linha rolável e o resto atrás do botão Filtros */}
      <div className="flex flex-col gap-2 md:hidden">
        <div role="group" aria-label={t("filters.shortcuts")} className="-mx-3 flex snap-x snap-proximity scroll-px-3 gap-1.5 overflow-x-auto px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0 [&>*]:snap-start">
          {shortcuts}
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" className="relative shrink-0" onClick={() => setOpen(true)}>
            <SlidersHorizontal />
            {t("filters.button")}
            {extra > 0 && (
              <span className="grid min-w-5 place-items-center rounded-full bg-primary px-1 text-xs leading-5 font-medium text-primary-foreground" aria-label={t("filters.active", { count: extra })}>{extra}</span>
            )}
          </Button>
          <p className="min-w-0 truncate text-xs text-muted-foreground" aria-live="polite">{summary}</p>
        </div>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" className="gap-0 rounded-t-xl p-0">
            <SheetHeader className="border-b p-4 pr-12 text-left">
              <SheetTitle>{t("filters.title")}</SheetTitle>
              <SheetDescription>{t("filters.sheetHint")}</SheetDescription>
            </SheetHeader>
            <Fields state={state} pipelines={pipelines} teams={teams} onChange={onChange} prefix="m" className="flex flex-col gap-3 p-4" />
            <div className="flex gap-2 border-t p-4">
              <Button type="button" variant="ghost" className="flex-1" disabled={!customized} onClick={reset}>
                <FilterX />
                {t("filters.clear")}
              </Button>
              <Button type="button" className="flex-1" onClick={() => setOpen(false)}>{t("filters.done")}</Button>
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* md+: o bloco de sempre */}
      <div className="hidden flex-col gap-3 md:flex">
        <div role="group" aria-label={t("filters.shortcuts")} className="flex flex-wrap gap-1.5">{shortcuts}</div>
        <div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @3xl:grid-cols-4 @5xl:grid-cols-[repeat(4,minmax(0,13rem))_1fr]">
          <Fields state={state} pipelines={pipelines} teams={teams} onChange={onChange} className="contents" />
          <div className="flex items-end @md:col-span-2 @3xl:col-span-1 @5xl:justify-end">
            <Button type="button" variant="ghost" size="sm" disabled={!customized} onClick={reset}>
              <FilterX />
              {t("filters.clear")}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}