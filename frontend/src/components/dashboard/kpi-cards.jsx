import { ArrowDownRight, ArrowUpRight, Banknote, Layers, Minus, Percent, Repeat, Trophy } from "lucide-react";
import { Suspense, lazy } from "react";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { SERIES_KEY, delta, deltaDirection } from "@/lib/dashboard.js";
import { formatMoney, formatNumber, formatPercent } from "@/lib/format.js";
import { cn } from "@/lib/utils";

const Sparkline = lazy(() => import("@/components/dashboard/charts.jsx").then((m) => ({ default: m.Sparkline })));

const KPIS = [
  { key: "new_deals", icon: Layers, kind: "count", tone: "primary" },
  { key: "won_deals", icon: Trophy, kind: "count", tone: "success" },
  { key: "won_value", icon: Banknote, kind: "money", tone: "success" },
  { key: "new_recurring", icon: Repeat, kind: "money", tone: "primary" },
  { key: "conversion_rate", icon: Percent, kind: "percent", tone: "primary" },
];

// Grade: 2 colunas no celular, 3+2 em larguras médias, 5 em uma linha só quando cabe.
const SPANS = ["@2xl:col-span-2 @5xl:col-span-1", "@2xl:col-span-2 @5xl:col-span-1", "@2xl:col-span-2 @5xl:col-span-1", "@2xl:col-span-3 @5xl:col-span-1", "col-span-2 @2xl:col-span-3 @5xl:col-span-1"];
const GRID = "grid grid-cols-2 gap-3 @2xl:grid-cols-6 @5xl:grid-cols-5";

const show = (kind, value) => (kind === "count" ? formatNumber(Number(value)) : kind === "money" ? formatMoney(value, { compact: true }) : formatPercent(Number(value)));

/** Variação contra o período anterior: verde/vermelho com seta; sem base vira "—". */
export function Delta({ current, previous }) {
  const { t } = useTranslation("dashboard");
  const pct = delta(current, previous);
  const dir = deltaDirection(pct);
  if (dir === null) {
    return (
      <span className="inline-flex items-center text-xs text-muted-foreground" title={t("kpi.noBase")}>
        <span aria-hidden="true">—</span>
        <span className="sr-only">{t("kpi.noBase")}</span>
      </span>
    );
  }
  const text = formatPercent(Math.abs(pct));
  const Icon = dir === "up" ? ArrowUpRight : dir === "down" ? ArrowDownRight : Minus;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs font-medium tabular-nums", dir === "up" && "text-success", dir === "down" && "text-destructive", dir === "flat" && "text-muted-foreground")}>
      <Icon className="size-3.5" aria-hidden="true" />
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{t(dir === "up" ? "kpi.deltaUp" : dir === "down" ? "kpi.deltaDown" : "kpi.deltaFlat", { pct: text })}</span>
    </span>
  );
}

function KpiCard({ spec, kpi, series }) {
  const { t } = useTranslation("dashboard");
  const { icon: Icon, kind, tone, key } = spec;
  const values = SERIES_KEY[key] ? series.map((p) => Number(p[SERIES_KEY[key]])) : null;
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-3 @lg:p-4">
      <div className="flex items-start gap-2 text-xs text-muted-foreground @lg:text-sm">
        <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 leading-tight" title={key === "conversion_rate" ? t("kpi.conversionHint") : undefined}>{t(`kpi.${key}`)}</span>
      </div>
      <div className="text-xl font-semibold tracking-tight tabular-nums @lg:text-2xl" title={kind === "money" ? formatMoney(kpi.current) : undefined}>
        {show(kind, kpi.current)}
        {key === "new_recurring" && <span className="ml-1 text-xs font-normal text-muted-foreground">{t("kpi.perMonth")}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <Delta current={kpi.current} previous={kpi.previous} />
        <span className="text-xs text-muted-foreground">{t("kpi.previous", { value: show(kind, kpi.previous) })}</span>
      </div>
      <div className="mt-auto h-9 pt-1" aria-hidden="true">
        {values && (
          <Suspense fallback={<Skeleton className="h-full w-full" />}>
            <Sparkline values={values} tone={tone} />
          </Suspense>
        )}
      </div>
    </div>
  );
}

export function KpiSkeleton() {
  const { t } = useTranslation("dashboard");
  return (
    <div className={GRID} role="status" aria-label={t("states.loading")}>
      {KPIS.map((k, i) => (
        <Skeleton key={k.key} className={cn("h-[148px] rounded-xl", SPANS[i])} />
      ))}
    </div>
  );
}

export function KpiCards({ data }) {
  return (
    <div className={GRID}>
      {KPIS.map((spec, i) => (
        <div key={spec.key} className={cn("animate-crm-rise min-w-0 *:h-full", SPANS[i])} style={{ animationDelay: `${i * 45}ms`, "--rise": "6px" }}>
          <KpiCard spec={spec} kpi={data.kpis[spec.key]} series={data.series} />
        </div>
      ))}
    </div>
  );
}