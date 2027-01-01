"use client";

import { useId, type CSSProperties, type ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

export type HandleProps = Record<string, unknown>;

function Item({
  id,
  className,
  style: extra,
  children,
}: {
  id: string;
  className?: string;
  style?: CSSProperties;
  children: (handle: HandleProps, dragging: boolean) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style: CSSProperties = {
    ...extra,
    transform: CSS.Translate.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    position: "relative",
  };
  return (
    <li ref={setNodeRef} style={style} className={`${className ?? ""} ${isDragging ? "opacity-80 shadow-sm" : ""}`}>
      {children({ ...attributes, ...listeners, ref: setActivatorNodeRef }, isDragging)}
    </li>
  );
}

/** A drag-and-drop list (mouse, touch and keyboard). */
export function SortableList<T>({
  items,
  getId,
  onReorder,
  children,
  layout = "list",
  className = "",
  itemClassName,
  itemStyle,
}: {
  items: T[];
  getId: (item: T) => string;
  onReorder: (items: T[]) => void;
  children: (item: T, index: number, handle: HandleProps, dragging: boolean) => ReactNode;
  layout?: "list" | "grid";
  className?: string;
  itemClassName?: (item: T) => string;
  itemStyle?: (item: T) => CSSProperties | undefined;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = items.map(getId);
  const dndId = useId(); // stable across server and client (avoids hydration mismatch)

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    onReorder(arrayMove(items, from, to));
  };

  return (
    <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={layout === "grid" ? rectSortingStrategy : verticalListSortingStrategy}>
        <ul className={className}>
          {items.map((item, i) => (
            <Item key={ids[i]} id={ids[i]} className={itemClassName?.(item)} style={itemStyle?.(item)}>
              {(handle, dragging) => children(item, i, handle, dragging)}
            </Item>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

export function DragHandle({ handle, label = "Drag to reorder" }: { handle: HandleProps; label?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="flex h-9 w-7 shrink-0 cursor-grab touch-none items-center justify-center text-mute hover:text-ink active:cursor-grabbing"
      {...handle}
    >
      <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden>
        {[2, 7, 12].map((y) => (
          <g key={y}>
            <circle cx="2" cy={y} r="1.2" fill="currentColor" />
            <circle cx="8" cy={y} r="1.2" fill="currentColor" />
          </g>
        ))}
      </svg>
    </button>
  );
}
