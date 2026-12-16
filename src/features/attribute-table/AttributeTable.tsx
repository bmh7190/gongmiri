import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { DataGrid, type RenderCellProps } from "react-data-grid";
import "react-data-grid/lib/styles.css";
import AttributeSearch from "./AttributeSearch";
import ColumnManager from "./ColumnManager";
import type { TableState } from "./use-table-state";
import { useContainedGridInteraction } from "./use-contained-grid-interaction";
import type { FeatureId } from "../../domain/types";
import type { AttributeRow } from "../../domain/attribute-rows";
import { useGridColumns } from "./use-grid-columns";
import { useGridRows } from "./use-grid-rows";
import "./attribute-table.css";

const GRID_ROW_HEIGHT = 34;

const getGridRowKey = (row: AttributeRow) => row.id;

type AttributeTableProps = {
  table: TableState;
  selectedId: FeatureId | null;
  onSelect: (id: FeatureId) => void;
  onExport?: (trigger: HTMLButtonElement, visibleFields: string[]) => void;
  exportOpen?: boolean;
};

export default function AttributeTable({
  table,
  selectedId,
  onSelect,
  onExport,
  exportOpen = false,
}: AttributeTableProps) {
  const { layout, dispatch, visible, pins, sortColumns, onSortColumnsChange } = table;
  const { t } = useTranslation();
  const { gridRef, sectionRef } = useContainedGridInteraction(GRID_ROW_HEIGHT);

  const { sourceRows, sortedRows } = useGridRows(table.query.result, sortColumns);
  const { ids, toggle } = table.checked;
  const renderRowNumber = useCallback(({ row, rowIdx, tabIndex }: RenderCellProps<AttributeRow>) => (
    <span className="react-table__check">
      <input
        type="checkbox"
        tabIndex={tabIndex}
        aria-label={t("table.checkRow", { number: rowIdx + 1 })}
        checked={ids.has(row.id)}
        onMouseDown={event => event.preventDefault()}
        onClick={event => event.stopPropagation()}
        onChange={() => toggle(row.id)}
      />
      {rowIdx + 1}
    </span>
  ), [ids, toggle, t]);
  const gridColumns = useGridColumns(sourceRows, table, t("table.unnamed"), renderRowNumber);

  const handleGridColumnReorder = useCallback((from: string, to: string) => {
    dispatch({ type: "move", from, to });
  }, [dispatch]);
  const handleGridCellClick = useCallback(
    ({ row }: { row: AttributeRow }) => onSelect(row.id),
    [onSelect],
  );
  const getGridRowClass = useCallback(
    (row: AttributeRow) => row.id === selectedId ? "is-selected" : undefined,
    [selectedId],
  );

  return (
    <section ref={sectionRef} className="react-table" aria-labelledby="attribute-table-title">
      <div className="react-table__title">
        <div>
          <h2 id="attribute-table-title">{t("table.title")}</h2>
        </div>
        <div className="react-table__title-actions">
          {onExport && (
            <button
              type="button"
              className="react-table__export-button"
              aria-label={t("export.open")}
              aria-controls="export-dialog"
              aria-expanded={exportOpen}
              disabled={table.query.pending || Boolean(table.query.error)}
              title={t("export.open")}
              onClick={(event) => onExport(event.currentTarget, visible)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3v10m0 0 4-4m-4 4-4-4M5 15v4h14v-4" />
              </svg>
            </button>
          )}
          <ColumnManager layout={layout} dispatch={dispatch} visibleCount={visible.length} pins={pins} />
        </div>
      </div>

      <AttributeSearch table={table} />
      <DataGrid
        ref={gridRef}
        className="react-table__grid"
        aria-label={t("table.title")}
        columns={gridColumns}
        rows={sortedRows}
        rowKeyGetter={getGridRowKey}
        sortColumns={sortColumns}
        onSortColumnsChange={onSortColumnsChange}
        onColumnsReorder={handleGridColumnReorder}
        onCellMouseDown={(_args, event) => event.preventGridDefault()}
        onCellClick={handleGridCellClick}
        rowClass={getGridRowClass}
        rowHeight={GRID_ROW_HEIGHT}
        headerRowHeight={36}
      />
    </section>
  );
}
