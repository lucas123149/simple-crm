import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { moveItem } from "@/lib/config.js";
import { cn } from "@/lib/utils";

/** Linha só de apresentação: serve à lista e ao DragOverlay (que não pode registrar outro sortable). */
function RowView({ item, index, count, label, dragging, overlay, onMove, children, actions, disabled, rowRef, style, isDragging, handleProps }) {
  const { t } = useTranslation("config");
  return (
    <li
      ref={rowRef}
      style={style}
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border bg-card p-2 pr-3",
        isDragging && !overlay && "opacity-40",
        overlay && "shadow-lg ring-2 ring-primary/40",
        dragging && !isDragging && "transition-colors",
      )}
    >
      {!disabled && (
        <Button
          ref={handleProps?.ref}
          variant="ghost"
          size="icon"
          className="size-8 shrink-0 cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
          aria-label={t("sort.handle", { name: label(item) })}
          {...handleProps?.attrs}
        >
          <GripVertical />
        </Button>
      )}
      <div className="min-w-32 flex-1 basis-32">{children}</div>
      {!disabled && (
        <div className="ml-auto flex shrink-0 items-center">
          <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" disabled={index === 0} onClick={() => onMove(index, index - 1)} aria-label={t("sort.up", { name: label(item) })}>
            <ArrowUp />
          </Button>
          <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" disabled={index === count - 1} onClick={() => onMove(index, index + 1)} aria-label={t("sort.down", { name: label(item) })}>
            <ArrowDown />
          </Button>
        </div>
      )}
      {actions && <div className="flex shrink-0 items-center">{actions}</div>}
    </li>
  );
}

function Row({ item, disabled, ...rest }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled });
  return (
    <RowView
      {...rest}
      item={item}
      disabled={disabled}
      rowRef={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      isDragging={isDragging}
      handleProps={{ ref: setActivatorNodeRef, attrs: { ...attributes, ...listeners } }}
    />
  );
}

/**
 * Lista reordenável (mouse, toque e teclado: Espaço pega, setas movem, Espaço solta) com
 * botões subir/descer como alternativa. `onReorder` recebe os ids na nova ordem.
 */
export function SortableList({ items, label, onReorder, renderItem, renderActions, disabled = false }) {
  const { t } = useTranslation("config");
  const [activeId, setActiveId] = useState(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const ids = items.map((i) => i.id);
  const active = items.find((i) => i.id === activeId);
  const nameOf = (id) => label(items.find((i) => i.id === id) ?? { name: "" });

  const move = (from, to) => onReorder(moveItem(ids, from, to));
  const announcements = {
    onDragStart: ({ active: a }) => t("sort.picked", { name: nameOf(a.id), position: ids.indexOf(a.id) + 1, total: ids.length }),
    onDragOver: ({ active: a, over }) => (over ? t("sort.over", { name: nameOf(a.id), position: ids.indexOf(over.id) + 1, total: ids.length }) : undefined),
    onDragEnd: ({ active: a, over }) => t("sort.dropped", { name: nameOf(a.id), position: (over ? ids.indexOf(over.id) : ids.indexOf(a.id)) + 1, total: ids.length }),
    onDragCancel: ({ active: a }) => t("sort.cancelled", { name: nameOf(a.id) }),
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements, screenReaderInstructions: { draggable: t("sort.instructions") } }}
      onDragStart={({ active: a }) => setActiveId(a.id)}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={({ active: a, over }) => {
        setActiveId(null);
        if (over && a.id !== over.id) move(ids.indexOf(a.id), ids.indexOf(over.id));
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={disabled}>
        <ul className="flex flex-col gap-2" aria-label={t("sort.listLabel")}>
          {items.map((item, index) => (
            <Row key={item.id} item={item} index={index} count={items.length} label={label} dragging={!!activeId} onMove={move} actions={renderActions?.(item)} disabled={disabled}>
              {renderItem(item)}
            </Row>
          ))}
        </ul>
      </SortableContext>
      {createPortal(
      <DragOverlay dropAnimation={{ duration: 160 }}>
        {active && (
          <ul>
            <RowView item={active} index={ids.indexOf(active.id)} count={items.length} label={label} overlay onMove={move}>
              {renderItem(active)}
            </RowView>
          </ul>
        )}
      </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}
