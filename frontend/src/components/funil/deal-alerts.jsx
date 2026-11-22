import { Ban, Clock, CopyCheck, UserRoundX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { app } from "@/config/app.js";
import { dealAlerts, splitAlerts } from "@/lib/deal-alerts.js";

const ICONS = { duplicate: CopyCheck, stale: Clock, noContact: UserRoundX, zeroValue: Ban };
const TONE = { duplicate: "text-destructive", stale: "text-muted-foreground", noContact: "text-muted-foreground", zeroValue: "text-muted-foreground" };

/**
 * Ícones de alerta do card (no máximo 2 + "+N"). O ícone é decorativo: quem usa leitor de tela
 * ouve todos os alertas no texto escondido, e o tooltip lista todos no hover.
 */
export function DealAlerts({ deal }) {
  const { t } = useTranslation("funil");
  const alerts = dealAlerts(deal, { staleDays: app.staleDays });
  if (!alerts.length) return null;
  const label = (a) => t(`card.alerts.${a.key}`, { days: a.days, count: a.days });
  const { shown, hidden } = splitAlerts(alerts);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="ml-auto inline-flex items-center gap-1 text-xs" data-alerts={alerts.length}>
          {shown.map((a) => {
            const Icon = ICONS[a.key];
            return <Icon key={a.key} className={`size-3.5 ${TONE[a.key]}`} aria-hidden="true" />;
          })}
          {hidden.length > 0 && <span className="font-medium text-muted-foreground tabular-nums" aria-hidden="true">+{hidden.length}</span>}
          <span className="sr-only">{`${t("card.alerts.label")}: ${alerts.map(label).join("; ")}`}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" align="end" className="max-w-56">
        <ul className="flex flex-col gap-1">
          {alerts.map((a) => {
            const Icon = ICONS[a.key];
            return (
              <li key={a.key} className="flex items-start gap-1.5">
                <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>{label(a)}</span>
              </li>
            );
          })}
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}