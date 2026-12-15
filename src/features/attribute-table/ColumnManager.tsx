import type { Dispatch } from "react";
import { useTranslation } from "react-i18next";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { ColumnAction, ColumnLayout } from "./column-layout";

type SortableColumnOptionProps = {
  columnId: string;
  visible: boolean;
  pinned: false | "start" | "end";
  moveLabel: string;
  pinStartLabel: string;
  pinEndLabel: string;
  onToggleVisibility: () => void;
  onTogglePin: (side: "start" | "end") => void;
};

function SortableColumnOption({
  columnId,
  visible,
  pinned,
  moveLabel,
  pinStartLabel,
  pinEndLabel,
  onToggleVisibility,
  onTogglePin,
}: SortableColumnOptionProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: columnId });

  return (
    <div
      ref={setNodeRef}
      className={`react-table__column-option${isDragging ? " is-dragging" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        type="button"
        className="react-table__drag-handle"
        aria-label={moveLabel}
        {...attributes}
        {...listeners}
      >
        ⠿
      </button>
      <label>
        <input
          type="checkbox"
          checked={visible}
          onChange={onToggleVisibility}
        />
        <span title={columnId}>{columnId}</span>
      </label>
      <div className="react-table__pin-actions">
        <button
          type="button"
          className={pinned === "start" ? "is-active" : ""}
          aria-label={pinStartLabel}
          aria-pressed={pinned === "start"}
          onClick={() => onTogglePin("start")}
        >
          ←
        </button>
        <button
          type="button"
          className={pinned === "end" ? "is-active" : ""}
          aria-label={pinEndLabel}
          aria-pressed={pinned === "end"}
          onClick={() => onTogglePin("end")}
        >
          →
        </button>
      </div>
    </div>
  );
}

type ManagerProps = {
  layout: ColumnLayout;
  dispatch: Dispatch<ColumnAction>;
  visibleCount: number;
  pins: ReadonlyMap<string, "start" | "end">;
};

export default function ColumnManager({ layout, dispatch, visibleCount, pins }: ManagerProps) {
  const { t } = useTranslation();
  const dragSensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const handleColumnDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    dispatch({ type: "move", from: String(active.id), to: String(over.id) });
  };

  return (
    <details className="react-table__column-manager">
      <summary>
        {t("table.columns")} {visibleCount}/{layout.order.length}
      </summary>
      <div className="react-table__column-menu">
        <div>
          <strong>{t("table.columnVisibility")}</strong>
          <button
            type="button"
            onClick={() => dispatch({ type: "showAll" })}
          >
            {t("table.showAllColumns")}
          </button>
        </div>
        <div className="react-table__column-list">
          <DndContext
            sensors={dragSensors}
            collisionDetection={closestCenter}
            autoScroll={false}
            onDragEnd={handleColumnDragEnd}
          >
            <SortableContext
              items={layout.order}
              strategy={verticalListSortingStrategy}
            >
              {layout.order.map((columnId) => (
                <SortableColumnOption
                  key={columnId}
                  columnId={columnId}
                  visible={!layout.hidden.has(columnId)}
                  pinned={pins.get(columnId) ?? false}
                  moveLabel={t("table.moveColumn", { column: columnId })}
                  pinStartLabel={t("table.pinColumnStart", { column: columnId })}
                  pinEndLabel={t("table.pinColumnEnd", { column: columnId })}
                  onToggleVisibility={() => dispatch({ type: "toggle", id: columnId })}
                  onTogglePin={(side) => dispatch({ type: "pin", id: columnId, side })}
                />
              ))}
            </SortableContext>
          </DndContext>
        </div>
      </div>
    </details>
  );
}
