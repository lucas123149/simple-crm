import { Suspense, lazy } from "react";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import { METRICS, mergeSeries } from "@/lib/dashboard.js";
import { formatMoney, formatNumber } from "@/lib/format.js";
import { cn } from "@/lib/utils";

const TrendChart = lazy(() => import("@/components/dashboard/charts.jsx").then((m) => ({ default: m.TrendChart })));

const TONE = { new_deals: "primary", won_deals: "success", won_value: "success" };
const dateFmt = (lang, opts) => new Intl.DateTimeFormat(lang, opts);
const asDate = (iso) => new Date(`${iso}T12:00:00`);
const sum = (rows, key) => rows.reduce((acc, r) => acc + (r[key] ?? 0), 0);

/** Gráfico de área: período atual contra o anterior, com seletor de métrica. */
export function TrendCard({ data, metric, onMetric }) {
  const { t, i18n } = useTranslation("dashboard");
  const isMobile = useIsMobile();
  const lang = i18n.resolvedLanguage;
  const rows = mergeSeries(data.series, data.previous_series, metric);
  const money = metric === "won_value";
  const formatValue = (v) => (money ? formatMoney(v, { compact: true }).replace(/[,.]00(?!\d)/, "") : formatNumber(v));
  const short = dateFmt(lang, { day: "2-digit", month: "short" });
  const full = dateFmt(lang, { day: "2-digit", month: "short", year: "numeric" });
  const formatDate = (iso) => (iso ? (data.granularity === "week" ? t("chart.weekOf", { date: full.format(asDate(iso)) }) : full.format(asDate(iso))) : "");
  const metricLabel = t(`kpi.${metric}`);

  return (
    <section aria-labelledby="trend-title" className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-3 @lg:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="trend-title" className="text-sm font-semibold">{t("chart.title")}</h3>
        <div role="group" aria-label={t("chart.metrics")} className="inline-flex rounded-lg border p-0.5">
          {METRICS.map((m) => (
            <button key={m} type="button" aria-pressed={metric === m} onClick={() => onMetric(m)} className={cn("rounded-md px-2.5 py-1 text-xs font-medium transition-colors @lg:text-sm", metric === m ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground")}>
              {t(`kpi.${m}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: TONE[metric] === "success" ? "var(--success)" : "var(--primary)" }} aria-hidden="true" />{t("chart.current")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-muted-foreground" aria-hidden="true" />{t("chart.previous")}</span>
      </div>
      <div role="img" aria-label={t("chart.summary", { metric: metricLabel, current: formatValue(sum(rows, "current")), previous: formatValue(sum(rows, "previous")), granularity: t(`chart.${data.granularity}`) })}>
        <Suspense fallback={<Skeleton className="w-full" style={{ height: isMobile ? 200 : 260 }} />}>
          <TrendChart rows={rows} tone={TONE[metric]} height={isMobile ? 200 : 260} formatValue={formatValue} formatDate={formatDate} formatTick={(iso) => short.format(asDate(iso))} labels={{ current: t("chart.current"), previous: t("chart.previous") }} />
        </Suspense>
      </div>
      <table className="sr-only">
        <caption>{t("chart.tableCaption", { metric: metricLabel })}</caption>
        <thead>
          <tr><th>{t("chart.col.date")}</th><th>{t("chart.col.current")}</th><th>{t("chart.col.previous")}</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.date}><td>{formatDate(r.date)}</td><td>{formatValue(r.current)}</td><td>{r.previous === null ? "" : formatValue(r.previous)}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}