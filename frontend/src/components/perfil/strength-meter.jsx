import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

const COLORS = { 1: "bg-destructive", 2: "bg-warning", 3: "bg-info", 4: "bg-success" };

/** Medidor de força: 4 segmentos + texto (a cor nunca é o único sinal). */
export function StrengthMeter({ score, id }) {
  const { t } = useTranslation("perfil");
  if (!score) return null;
  return (
    <div id={id} className="flex flex-col gap-1.5" role="status">
      <div className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <span key={step} className={cn("h-1.5 flex-1 rounded-full bg-muted transition-colors duration-300", step <= score && COLORS[score])} />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {t("password.strength")}: <span className="font-medium text-foreground">{t(`password.levels.${score}`)}</span>
      </p>
    </div>
  );
}
