import { useDroppable } from "@dnd-kit/core";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AnimatedMoney } from "@/components/funil/animated-money";
import { DraggableDealCard } from "@/components/funil/deal-card";
import { formatNumber } from "@/lib/format.js";
import { cn } from "@/lib/utils";

export function BoardColumn({ group, tagColors, canMove, flashId, onOpen, onCreate, dragging }) {
  const { t } = useTranslation("funil");
  const { stage } = group;
  const { setNodeRef, isOver } = useDroppable({ id: `stage-${stage.id}`, disabled: !canMove });

  return (
    <section
      ref={setNodeRef}
      aria-label={stage.name}
      className={cn(
        "flex w-[84vw] max-w-80 shrink-0 snap-center flex-col rounded-xl border bg-muted/60 transition-colors sm:w-72",
        "max-h-[calc(100svh-11.5rem)]",
        dragging && "border-dashed",
        isOver && "border-primary bg-secondary ring-2 ring-primary/50",
      )}
    >
      <header className="flex flex-col gap-1 rounded-t-xl border-t-[3px] px-3 pt-2.5 pb-2" style={{ borderTopColor: stage.color }}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="truncate text-sm font-semibold">{stage.name}</h2>
          <Badge variant="secondary" className="tabular-nums" aria-label={t("board.count", { count: group.count })}>
            {formatNumber(group.count)}
          </Badge>
        </div>
        <div className="flex items-baseline gap-2 text-xs text-muted-foreground">
          <AnimatedMoney value={group.value} className="font-medium text-foreground" />
          {group.recurring > 0 && (
            <span className="truncate">
              + <AnimatedMoney value={group.recurring} />
              {t("card.perMonth")}
            </span>
          )}
        </div>
      </header>
      <div className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto p-2 pt-1">
        {group.deals.map((deal, index) => (
          <DraggableDealCard key={deal.id} deal={deal} index={index} tagColors={tagColors} canMove={canMove} onOpen={onOpen} flash={flashId === deal.id} />
        ))}
        {group.count === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
            <p>{canMove && dragging ? t("board.dropHere") : t("board.emptyColumn")}</p>
            {onCreate && !dragging && (
              <Button variant="ghost" size="sm" onClick={() => onCreate(stage.id)}>
                <Plus data-icon="inline-start" />
                {t("toolbar.newDeal")}
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
