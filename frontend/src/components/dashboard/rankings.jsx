import { Megaphone } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { barShare, rankingHref } from "@/lib/dashboard.js";
import { formatMoney } from "@/lib/format.js";
import { cn } from "@/lib/utils";

function Row({ kind, row, share, state }) {
  const { t } = useTranslation("dashboard");
  const href = rankingHref(kind, row, state);
  const meta = [t("ranking.deals", { count: row.deals }), t("ranking.won", { count: row.won })];
  if (kind === "campaign") meta.splice(0, 2, t("ranking.visits", { count: row.visits }), t("ranking.leads", { count: row.leads }), t("ranking.sales", { count: row.won }));
  const inner = (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-sm font-medium">{row.name}</span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{formatMoney(row.won_value, { compact: true })}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div className="h-full min-w-px rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.max(share, 0) * 100}%`, opacity: share > 0 ? 1 : 0 }} />
      </div>
      <p className="truncate text-xs text-muted-foreground">{meta.join(" · ")}</p>
    </>
  );
  const cls = "flex flex-col gap-1.5 rounded-lg px-2 py-1.5 -mx-2 outline-none";
  return (
    <li>
      {href ? (
        <Link to={href} className={cn(cls, "hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring")} aria-label={`${t("ranking.open", { name: row.name })}: ${formatMoney(row.won_value)}; ${meta.join(", ")}`}>
          {inner}
        </Link>
      ) : (
        <div className={cls} title={t("ranking.noLink", { name: row.name })}>{inner}</div>
      )}
    </li>
  );
}

/** Ranking de barras horizontais por valor ganho; cada linha abre o relatório filtrado. */
export function Ranking({ kind, rows, state, hint, emptyAction }) {
  const { t } = useTranslation("dashboard");
  const shares = barShare(rows);
  const empty = kind === "campaign" ? t("ranking.campaignEmpty") : t("ranking.empty");
  return (
    <section aria-labelledby={`rank-${kind}`} className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-3 @lg:p-4">
      <h3 id={`rank-${kind}`} className="text-sm font-semibold">{t(`ranking.${kind}`)}</h3>
      {rows.length === 0 ? (
        <div className="flex flex-col items-start gap-2 py-2 text-sm text-muted-foreground">
          <p>{empty}</p>
          {kind === "campaign" && emptyAction}
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {rows.map((row, i) => (
            <Row key={`${row.id}-${row.name}`} kind={kind} row={row} share={shares[i]} state={state} />
          ))}
        </ul>
      )}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </section>
  );
}

export function CampaignEmptyAction({ to }) {
  const { t } = useTranslation("dashboard");
  return (
    <Button asChild size="sm" variant="outline">
      <Link to={to}><Megaphone />{t("ranking.campaignEmptyAction")}</Link>
    </Button>
  );
}