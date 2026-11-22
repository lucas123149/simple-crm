import { useDraggable } from "@dnd-kit/core";
import { Repeat, UserRound } from "lucide-react";
import { m } from "motion/react";
import { useTranslation } from "react-i18next";
import { DealAlerts } from "@/components/funil/deal-alerts";
import { UserAvatar } from "@/components/user-avatar";
import { formatMoney } from "@/lib/format.js";
import { cn } from "@/lib/utils";

/** Tag: borda e ponto na cor da tag, nome em texto neutro (contraste AA em qualquer cor). */
export function TagChip({ name, color, className }) {
  const accent = color || "var(--muted-foreground)";
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1 rounded-full border-2 bg-background px-2 py-px text-xs font-medium text-foreground", className)} style={{ borderColor: accent }}>
      <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: accent }} aria-hidden="true" />
      <span className="truncate">{name}</span>
    </span>
  );
}

/** Aparência do card (também usada no DragOverlay). */
export function DealCardView({ deal, tagColors, dragging = false, className, ...props }) {
  const { t } = useTranslation("funil");
  const hasRecurring = Number(deal.recurring_value) > 0;
  return (
    <div
      className={cn(
        "relative flex flex-col gap-2 rounded-lg border bg-card p-3 text-left text-card-foreground shadow-xs transition-shadow",
        dragging ? "rotate-2 cursor-grabbing shadow-xl ring-2 ring-primary/40" : "hover:shadow-md",
        className,
      )}
      {...props}
    >
      <p className="line-clamp-2 text-sm leading-snug font-medium break-words">{deal.title}</p>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <UserRound className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{deal.contact_name || t("card.noContact")}</span>
      </p>
      <div className="flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums">
        <span className="font-semibold">{formatMoney(deal.value, { compact: true })}</span>
        {hasRecurring && (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Repeat className="size-3" aria-hidden="true" />
            {formatMoney(deal.recurring_value, { compact: true })}
            {t("card.perMonth")}
          </span>
        )}
        <DealAlerts deal={deal} />
      </div>
      <div className="flex items-end justify-between gap-2">
        <div className="flex min-w-0 flex-wrap gap-1">
          {deal.tags?.slice(0, 3).map((name) => (
            <TagChip key={name} name={name} color={tagColors?.[name]} className="max-w-28" />
          ))}
          {deal.tags?.length > 3 && <span className="text-xs text-muted-foreground">+{deal.tags.length - 3}</span>}
        </div>
        <span title={deal.owner_name || t("card.unassigned")} className="shrink-0">
          <UserAvatar me={{ avatar: deal.owner_avatar, name: deal.owner_name || "?" }} className="size-6 text-xs" />
        </span>
      </div>
    </div>
  );
}

export function DraggableDealCard({ deal, index, tagColors, canMove, onOpen, flash }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `deal-${deal.id}`, data: { deal }, disabled: !canMove });

  return (
    <m.div
      ref={setNodeRef}
      initial={{ opacity: 0, y: 8 }}
      animate={flash ? { opacity: 1, y: 0, x: [0, -7, 7, -4, 4, 0] } : { opacity: 1, y: 0, x: 0 }}
      transition={flash ? { duration: 0.45 } : { duration: 0.2, delay: Math.min(index, 8) * 0.025 }}
      data-tour="card"
      className={cn("shrink-0 touch-manipulation outline-none", isDragging && "opacity-30")}
      {...(canMove ? attributes : { role: "button", tabIndex: 0 })}
      {...(canMove ? listeners : {})}
      onClick={() => onOpen(deal.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          onOpen(deal.id);
        } else if (canMove) {
          listeners?.onKeyDown?.(event);
        }
      }}
    >
      <DealCardView
        deal={deal}
        tagColors={tagColors}
        className={cn("cursor-pointer focus-visible:ring-2", flash && "border-destructive ring-2 ring-destructive/40")}
      />
    </m.div>
  );
}
