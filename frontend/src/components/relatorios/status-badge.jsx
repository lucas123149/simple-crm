import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const STYLE = {
  open: "border-sky-600/30 bg-sky-600/10 text-sky-800 dark:text-sky-300",
  won: "border-emerald-600/30 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  lost: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function StatusBadge({ status }) {
  const { t } = useTranslation("relatorios");
  return (
    <Badge variant="outline" className={cn("font-medium", STYLE[status])}>
      {t(`status.${status}`, { defaultValue: status })}
    </Badge>
  );
}
