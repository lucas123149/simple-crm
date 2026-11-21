import { Banknote, Layers, Repeat } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney, formatNumber } from "@/lib/format.js";
import { useTween } from "@/lib/use-tween.js";
import { cn } from "@/lib/utils";

function Card({ icon: Icon, label, children, busy }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden="true" />
        {label}
      </div>
      <div className={cn("flex flex-wrap items-baseline gap-x-1 text-2xl font-semibold tracking-tight transition-opacity", busy && "opacity-60")} style={{ fontVariantNumeric: "tabular-nums" }}>
        {children}
      </div>
    </div>
  );
}

function Count({ value }) {
  return formatNumber(Math.round(useTween(value)));
}
function Money({ value }) {
  const shown = useTween(value);
  return <span title={formatMoney(value)}>{formatMoney(shown, { compact: true })}</span>;
}

/** Cards de totais com números que "rolam" até o novo valor. `data` é a resposta do relatório. */
export function ReportTotals({ data, loading, fetching }) {
  const { t } = useTranslation("relatorios");
  if (loading) {
    return (
      <div className="grid gap-3 @3xl:grid-cols-3" role="status" aria-label={t("states.loading")}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[88px] rounded-xl" />
        ))}
      </div>
    );
  }
  const value = Number(data.totals.value);
  const recurring = Number(data.totals.recurring_value);
  return (
    <div className="grid gap-3 @3xl:grid-cols-3">
      <Card icon={Layers} label={t("totals.deals")} busy={fetching}>
        <Count value={data.count} />
      </Card>
      <Card icon={Banknote} label={t("totals.value")} busy={fetching}>
        <Money value={value} />
      </Card>
      <Card icon={Repeat} label={t("totals.recurring")} busy={fetching}>
        <Money value={recurring} />
        <span className="text-sm font-normal text-muted-foreground">{t("totals.perMonth")}</span>
      </Card>
    </div>
  );
}
