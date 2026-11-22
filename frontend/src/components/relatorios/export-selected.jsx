import { Download, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format.js";
import { exportUrl } from "@/lib/reports.js";
import { idsParam } from "@/lib/selection.js";

/** Barra que aparece com linhas marcadas: exporta só elas (ids=), com os mesmos filtros e a mesma ordem. */
export function ExportSelected({ selected, filters, ordering, onClear }) {
  const { t } = useTranslation("relatorios");
  if (selected.size === 0) return null;
  return (
    <div role="region" aria-label={t("select.bar")} className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2">
      <p className="mr-auto text-sm font-medium" aria-live="polite">{t("select.count", { count: selected.size, n: formatNumber(selected.size) })}</p>
      <Button type="button" variant="ghost" size="sm" onClick={onClear}>
        <X />
        {t("select.clear")}
      </Button>
      <Button asChild size="sm">
        <a href={exportUrl(filters, ordering, idsParam(selected))}>
          <Download />
          {t("select.export", { n: formatNumber(selected.size) })}
        </a>
      </Button>
    </div>
  );
}