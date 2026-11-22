import { Download, FilterX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/date-picker.jsx";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DATE_FIELDS, PERIODS, STATUSES, activePeriod, countActive, exportUrl, periodRange } from "@/lib/reports.js";
import { cn } from "@/lib/utils";

const ALL = "__all";

function Filter({ id, label, value, onChange, options, disabled, placeholder }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? "" : v)} disabled={disabled}>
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

/** Todos os filtros; cada mudança vai direto para a URL (sem botão "Filtrar"). */
export function ReportFilters({ filters, ordering, pipelines, tags, sources, campaigns = [], teams = [], onChange, onClear }) {
  const { t } = useTranslation("relatorios");
  const pipeline = pipelines.find((p) => String(p.id) === filters.pipeline);
  const stages = pipeline ? [...pipeline.stages].sort((a, b) => a.order - b.order) : [];
  const active = countActive(filters);
  // O painel liga a origem pelo id (a API aceita id ou nome); a lista usa o nome.
  const sourceValue = sources.find((x) => String(x.id) === filters.source)?.name ?? filters.source;
  // Um link do painel pode trazer um código que não está (mais) na lista: segue selecionável.
  const campaignOptions = campaigns.map((c) => ({ value: c.code, label: c.name }));
  if (filters.campaign && !campaignOptions.some((o) => o.value === filters.campaign)) campaignOptions.push({ value: filters.campaign, label: filters.campaign });
  const period = activePeriod(filters);

  return (
    <section aria-label={t("filters.title")} className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2 @2xl:grid-cols-3 @5xl:grid-cols-4 @7xl:grid-cols-6">
        <Filter id="f-status" label={t("filters.status")} placeholder={t("filters.allStatus")} value={filters.status} onChange={(v) => onChange({ status: v })} options={STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))} />
        <Filter id="f-pipeline" label={t("filters.pipeline")} placeholder={t("filters.allPipelines")} value={filters.pipeline} onChange={(v) => onChange({ pipeline: v, stage: "" })} options={pipelines.map((p) => ({ value: String(p.id), label: p.name }))} />
        <Filter id="f-stage" label={t("filters.stage")} placeholder={pipeline ? t("filters.allStages") : t("filters.pickPipeline")} value={filters.stage} onChange={(v) => onChange({ stage: v })} disabled={!pipeline} options={stages.map((s) => ({ value: String(s.id), label: s.name }))} />
        <Filter id="f-tag" label={t("filters.tag")} placeholder={t("filters.allTags")} value={filters.tag} onChange={(v) => onChange({ tag: v })} options={tags.map((x) => ({ value: x.name, label: x.name }))} />
        <Filter id="f-source" label={t("filters.source")} placeholder={t("filters.allSources")} value={sourceValue} onChange={(v) => onChange({ source: v })} options={sources.map((x) => ({ value: x.name, label: x.name }))} />
        <Filter id="f-campaign" label={t("filters.campaign")} placeholder={t("filters.allCampaigns")} value={filters.campaign} onChange={(v) => onChange({ campaign: v })} options={campaignOptions} />
        {teams.length > 0 && (
          <Filter id="f-team" label={t("filters.team")} placeholder={t("filters.allTeams")} value={filters.team} onChange={(v) => onChange({ team: v })} options={teams.map((u) => ({ value: String(u.id), label: t("filters.teamOf", { name: u.name }) }))} />
        )}
      </div>

      <div className="flex flex-col gap-3 border-t pt-4 @3xl:flex-row @3xl:flex-wrap @3xl:items-end">
        <div className="grid grid-cols-1 gap-3 @lg:grid-cols-3 @3xl:flex @3xl:items-end">
          <Filter id="f-datefield" label={t("filters.dateField")} placeholder={t("dateField.created")} value={filters.date_field === "closed" ? "closed" : ""} onChange={(v) => onChange({ date_field: v })} options={DATE_FIELDS.slice(1).map((d) => ({ value: d, label: t(`dateField.${d}`) }))} />
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="f-from" className="text-xs text-muted-foreground">{t("filters.from")}</Label>
            <DatePicker id="f-from" label={t("filters.dateFromLabel")} className="w-full @3xl:w-44" value={filters.date_from} max={filters.date_to} onChange={(v) => onChange({ date_from: v })} />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="f-to" className="text-xs text-muted-foreground">{t("filters.to")}</Label>
            <DatePicker id="f-to" label={t("filters.dateToLabel")} className="w-full @3xl:w-44" value={filters.date_to} min={filters.date_from} onChange={(v) => onChange({ date_to: v })} />
          </div>
        </div>
        <div role="group" aria-label={t("filters.shortcuts")} className="flex flex-wrap gap-1.5">
          {PERIODS.map((p) => (
            <Button key={p} type="button" size="sm" variant={period === p ? "secondary" : "outline"} aria-pressed={period === p} onClick={() => onChange(period === p ? { date_from: "", date_to: "" } : periodRange(p))}>
              {t(`periods.${p}`)}
            </Button>
          ))}
        </div>
        <div className={cn("flex flex-wrap items-center gap-2 @3xl:ml-auto")}>
          <Button type="button" variant="ghost" size="sm" onClick={onClear} disabled={active === 0 && !filters.date_field}>
            <FilterX />
            {t("filters.clear")}
          </Button>
          <Button asChild size="sm">
            <a href={exportUrl(filters, ordering)}>
              <Download />
              {t("export")}
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
}
