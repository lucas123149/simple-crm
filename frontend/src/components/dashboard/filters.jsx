import { FilterX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { DatePicker } from "@/components/date-picker.jsx";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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

/** Período (atalhos + De/Até), funil e equipe. Tudo vai direto para a URL. */
export function DashboardFilters({ state, pipelines, teams, onChange }) {
  const { t } = useTranslation("dashboard");
  const period = activeDashPeriod(state);
  const customized = period !== DEFAULT_DASH_PERIOD || state.pipeline || state.team;
  return (
    <section aria-label={t("filters.label")} className="flex flex-col gap-3 rounded-xl border bg-card p-3 @lg:p-4">
      <div role="group" aria-label={t("filters.shortcuts")} className="flex flex-wrap gap-1.5">
        {DASH_PERIODS.map((p) => (
          <Button key={p} type="button" size="sm" variant={period === p ? "secondary" : "outline"} aria-pressed={period === p} onClick={() => onChange(dashRange(p))}>
            {t(`periods.${p}`)}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @3xl:grid-cols-4 @5xl:grid-cols-[repeat(4,minmax(0,13rem))_1fr]">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="d-from" className="text-xs text-muted-foreground">{t("filters.from")}</Label>
          <DatePicker id="d-from" label={t("filters.from")} className="w-full" value={state.date_from} max={state.date_to} onChange={(v) => v && onChange({ date_from: v })} />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="d-to" className="text-xs text-muted-foreground">{t("filters.to")}</Label>
          <DatePicker id="d-to" label={t("filters.to")} className="w-full" value={state.date_to} min={state.date_from} onChange={(v) => v && onChange({ date_to: v })} />
        </div>
        <Pick id="d-pipeline" label={t("filters.pipeline")} placeholder={t("filters.allPipelines")} value={state.pipeline} onChange={(v) => onChange({ pipeline: v })} options={pipelines.map((p) => ({ value: String(p.id), label: p.name }))} />
        {teams.length > 0 && (
          <Pick id="d-team" label={t("filters.team")} placeholder={t("filters.allTeams")} value={state.team} onChange={(v) => onChange({ team: v })} options={teams.map((u) => ({ value: String(u.id), label: t("filters.teamOf", { name: u.name }) }))} />
        )}
        <div className="flex items-end @md:col-span-2 @3xl:col-span-1 @5xl:justify-end">
          <Button type="button" variant="ghost" size="sm" disabled={!customized} onClick={() => onChange({ ...dashRange(DEFAULT_DASH_PERIOD), pipeline: "", team: "" })}>
            <FilterX />
            {t("filters.clear")}
          </Button>
        </div>
      </div>
    </section>
  );
}