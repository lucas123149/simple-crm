import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney, formatNumber } from "@/lib/format.js";
import { useStatusBreakdown } from "@/lib/report-queries.js";
import { cn } from "@/lib/utils";

const BAR = { open: "bg-sky-500", won: "bg-emerald-500", lost: "bg-destructive" };

/** Mini gráfico por status em barras CSS (sem biblioteca): contagem e valor, com os demais filtros. */
export function StatusBreakdown({ filters }) {
  const { t } = useTranslation("relatorios");
  const { rows, isPending, isError } = useStatusBreakdown(filters);
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <section aria-labelledby="by-status" className="rounded-xl border bg-card p-4">
      <h3 id="by-status" className="text-sm font-semibold">{t("byStatus.title")}</h3>
      <p className="mb-3 text-xs text-muted-foreground">{t("byStatus.hint")}</p>
      {isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : isError ? (
        <p className="text-sm text-muted-foreground">{t("byStatus.error")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.status} className={cn("grid grid-cols-[7rem_1fr] items-center gap-x-3 gap-y-1 sm:grid-cols-[7rem_1fr_auto]", filters.status && filters.status !== r.status)}>
              <span className="text-sm font-medium whitespace-nowrap">{t(`status.${r.status}`)}</span>
              <div className="h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <div className={cn(filters.status && filters.status !== r.status && "opacity-40", "h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none", BAR[r.status])} style={{ width: `${r.value > 0 ? Math.max(3, (r.value / max) * 100) : 0}%` }} />
              </div>
              <span className="col-span-2 text-right text-xs text-muted-foreground sm:col-span-1 sm:w-48" style={{ fontVariantNumeric: "tabular-nums" }}>
                {t("byStatus.count", { count: r.count, n: formatNumber(r.count) })} · {formatMoney(r.value, { compact: true })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
