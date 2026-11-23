import { createPortal } from "react-dom";
import { keepInsideWindow } from "@/lib/board.js";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { isRetryable, notify } from "@/lib/notify.js";
import { missingRequired } from "@/lib/deal-form.js";
import { BoardColumn } from "@/components/funil/board-column";
import { DealCardView } from "@/components/funil/deal-card";
import { groupByStage, targetStage } from "@/lib/board.js";
import { useMoveDeal } from "@/lib/queries.js";

/** Teclado: setas esquerda/direita levam o card à coluna vizinha (Espaço pega e solta). */
export function columnKeyboardCoordinates(event, { context: { droppableRects, droppableContainers, collisionRect } }) {
  if (!collisionRect || (event.code !== "ArrowRight" && event.code !== "ArrowLeft")) return undefined;
  event.preventDefault();
  const columns = droppableContainers
    .getEnabled()
    .map((c) => ({ rect: droppableRects.get(c.id) }))
    .filter((c) => c.rect)
    .sort((a, b) => a.rect.left - b.rect.left);
  const center = collisionRect.left + collisionRect.width / 2;
  const at = columns.findIndex((c) => center >= c.rect.left && center <= c.rect.left + c.rect.width);
  const next = columns[Math.min(columns.length - 1, Math.max(0, (at < 0 ? 0 : at) + (event.code === "ArrowRight" ? 1 : -1)))];
  return next ? { x: next.rect.left + (next.rect.width - collisionRect.width) / 2, y: collisionRect.top } : undefined;
}

const collision = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

export default function Board({ pipeline, deals, tagColors, canMove, onOpenDeal, onCreate }) {
  const { t } = useTranslation("funil");
  const move = useMoveDeal();
  const [activeId, setActiveId] = useState(null);
  const [flashId, setFlashId] = useState(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnKeyboardCoordinates, keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] } }),
  );

  const groups = groupByStage(pipeline.stages, deals);
  const dealOf = (id) => deals.find((d) => `deal-${d.id}` === id);
  const stageName = (id) => pipeline.stages.find((s) => `stage-${s.id}` === id)?.name ?? "";
  const activeDeal = activeId ? dealOf(activeId) : null;

  function handleDragEnd({ active, over }) {
    setActiveId(null);
    const deal = dealOf(active.id);
    const stage = targetStage(over?.id, pipeline.stages);
    if (!deal || stage === null || stage === deal.stage) return;
    move.mutate(
      { id: deal.id, stage },
      {
        onError: (error) => {
          setFlashId(deal.id);
          setTimeout(() => setFlashId(null), 1200);
          notify.error(error.message, {
            duration: 9000,
            retry: isRetryable(error) ? () => move.mutate({ id: deal.id, stage }) : undefined,
            action: error.status === 400 ? { label: t("dnd.openForm"), onClick: () => onOpenDeal(deal.id, "form", missingRequired(pipeline.form_fields, deal.form_data)[0]) } : undefined,
          });
        },
      },
    );
  }

  const announcements = {
    onDragStart: ({ active }) => t("dnd.pickedUp", { title: dealOf(active.id)?.title }),
    onDragOver: ({ active, over }) => (over ? t("dnd.over", { title: dealOf(active.id)?.title, stage: stageName(over.id) }) : undefined),
    onDragEnd: ({ active, over }) => (over ? t("dnd.dropped", { title: dealOf(active.id)?.title, stage: stageName(over.id) }) : t("dnd.cancelled")),
    onDragCancel: () => t("dnd.cancelled"),
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
        autoScroll={{ acceleration: 6, threshold: { x: 0.18, y: 0.15 } }}
      onDragStart={({ active }) => setActiveId(active.id)}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
      accessibility={{ announcements, screenReaderInstructions: { draggable: t("dnd.instructions") } }}
    >
      <div className="-mx-4 flex min-h-0 flex-1 snap-x snap-mandatory items-start gap-3 overflow-x-auto px-4 pb-3 sm:snap-none md:-mx-6 md:px-6">
        {groups.map((group) => (
          <BoardColumn
            key={group.stage.id}
            group={group}
            tagColors={tagColors}
            canMove={canMove}
            flashId={flashId}
            dragging={!!activeId}
            onOpen={onOpenDeal}
            onCreate={canMove && group.stage.id === groups[0].stage.id ? onCreate : undefined}
          />
        ))}
      </div>
      {/* Portal no body: dentro do <main> (com transform) o "fixed" vira relativo e alarga a página durante o arraste. */}
        {createPortal(<DragOverlay dropAnimation={{ duration: 180 }} modifiers={[keepInsideWindow]}>{activeDeal && <DealCardView deal={activeDeal} tagColors={tagColors} dragging />}</DragOverlay>, document.body)}
    </DndContext>
  );
}
