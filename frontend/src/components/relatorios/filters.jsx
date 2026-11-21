import { Download, FilterX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
export function ReportFilters({ filters, pipelines, tags, sources, onChange, onClear }) {
  const { t } = useTranslation("relatorios");
  const pipeline = pipelines.find((p) => String(p.id) === filters.pipeline);
  const stages = pipeline ? [...pipeline.stages].sort((a, b) => a.order - b.order) : [];
  const active = countActive(filters);
  const period = activePeriod(filters);

  return (
    <section aria-label={t("filters.title")} className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Filter id="f-status" label={t("filters.status")} placeholder={t("filters.allStatus")} value={filters.status} onChange={(v) => onChange({ status: v })} options={STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))} />
        <Filter id="f-pipeline" label={t("filters.pipeline")} placeholder={t("filters.allPipelines")} value={filters.pipeline} onChange={(v) => onChange({ pipeline: v, stage: "" })} options={pipelines.map((p) => ({ value: String(p.id), label: p.name }))} />
        <Filter id="f-stage" label={t("filters.stage")} placeholder={pipeline ? t("filters.allStages") : t("filters.pickPipeline")} value={filters.stage} onChange={(v) => onChange({ stage: v })} disabled={!pipeline} options={stages.map((s) => ({ value: String(s.id), label: s.name }))} />
        <Filter id="f-tag" label={t("filters.tag")} placeholder={t("filters.allTags")} value={filters.tag} onChange={(v) => onChange({ tag: v })} options={tags.map((x) => ({ value: x.name, label: x.name }))} />
        <Filter id="f-source" label={t("filters.source")} placeholder={t("filters.allSources")} value={filters.source} onChange={(v) => onChange({ source: v })} options={sources.map((x) => ({ value: x.name, label: x.name }))} />
      </div>

      <div className="flex flex-col gap-3 border-t pt-4 lg:flex-row lg:flex-wrap lg:items-end">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:flex lg:items-end">
          <Filter id="f-datefield" label={t("filters.dateField")} placeholder={t("dateField.created")} value={filters.date_field === "closed" ? "closed" : ""} onChange={(v) => onChange({ date_field: v })} options={DATE_FIELDS.slice(1).map((d) => ({ value: d, label: t(`dateField.${d}`) }))} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="f-from" className="text-xs text-muted-foreground">{t("filters.from")}</Label>
            <Input id="f-from" type="date" className="h-8 w-full lg:w-40" value={filters.date_from} max={filters.date_to || undefined} onChange={(e) => onChange({ date_from: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="f-to" className="text-xs text-muted-foreground">{t("filters.to")}</Label>
            <Input id="f-to" type="date" className="h-8 w-full lg:w-40" value={filters.date_to} min={filters.date_from || undefined} onChange={(e) => onChange({ date_to: e.target.value })} />
          </div>
        </div>
        <div role="group" aria-label={t("filters.shortcuts")} className="flex flex-wrap gap-1.5">
          {PERIODS.map((p) => (
            <Button key={p} type="button" size="sm" variant={period === p ? "secondary" : "outline"} aria-pressed={period === p} onClick={() => onChange(period === p ? { date_from: "", date_to: "" } : periodRange(p))}>
              {t(`periods.${p}`)}
            </Button>
          ))}
        </div>
        <div className={cn("flex flex-wrap items-center gap-2 lg:ml-auto")}>
          <Button type="button" variant="ghost" size="sm" onClick={onClear} disabled={active === 0 && !filters.date_field}>
            <FilterX />
            {t("filters.clear")}
          </Button>
          <Button asChild size="sm">
            <a href={exportUrl(filters)}>
              <Download />
              {t("export")}
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
}
