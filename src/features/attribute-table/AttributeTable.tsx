import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  DataGrid,
  type Column as GridColumn,
  type SortColumn as GridSortColumn,
} from "react-data-grid";
import "react-data-grid/lib/styles.css";
import ColumnManager from "./ColumnManager";
import { initialLayout, resolveLayout, updateLayout } from "./column-layout";
import { useContainedGridInteraction } from "./use-contained-grid-interaction";
import type {
  ColumnStat,
  FeatureCollectionGeometry,
  FeatureId,
} from "../../domain/types";
import {
  compareAttributeValues,
  type AttributeRow,
} from "../../domain/attribute-rows";
import "./attribute-table.css";

const WIDTH_SAMPLE_LIMIT = 400;

type GridAttributeRow = AttributeRow & { __rowNumber: number };

const GRID_DEFAULT_COLUMN_OPTIONS = {
  minWidth: 80,
  resizable: false,
  sortable: true,
  draggable: true,
} as const;
const getGridRowKey = (row: GridAttributeRow) => row.id;

type AttributeTableProps = {
  collection: FeatureCollectionGeometry;
  columns: ColumnStat[];
  selectedId: FeatureId | null;
  onSelect: (id: FeatureId) => void;
  onVisibleColumnOrderChange?: (columnIds: string[]) => void;
  onExport?: (trigger: HTMLButtonElement) => void;
  exportOpen?: boolean;
};

const formatCell = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : value.toFixed(3);
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "[object]";
    }
  }
  return String(value);
};

const estimateWidth = (values: unknown[]) => {
  const maxCharacters = values.reduce<number>(
    (max, value) => Math.max(max, formatCell(value).length),
    0,
  );
  return Math.min(280, Math.max(108, maxCharacters * 7.2 + 24));
};

export default function AttributeTable(props: AttributeTableProps) {
  const order = useMemo(
    () => props.columns.length
      ? props.columns.map((column) => column.name).filter(Boolean)
      : Object.keys(props.collection.features[0]?.properties ?? {}),
    [props.columns, props.collection],
  );

  // Reset the grid and its reducer together when a different schema is loaded.
  return <AttributeGrid key={JSON.stringify(order)} {...props} columnOrder={order} />;
}

function AttributeGrid({
  columnOrder,
  collection,
  selectedId,
  onSelect,
  onVisibleColumnOrderChange,
  onExport,
  exportOpen = false,
}: AttributeTableProps & { columnOrder: string[] }) {
  const { t } = useTranslation();
  const { gridRef, sectionRef } = useContainedGridInteraction();

  const sourceRows = useMemo(
    () =>
      collection.features.map((feature, index) => ({
        id: String(feature.id ?? `feature-${index}`),
        properties: (feature.properties ?? {}) as Record<string, unknown>,
      })),
    [collection],
  );
  const [layout, dispatch] = useReducer(updateLayout, columnOrder, initialLayout);
  const { visible, pins } = useMemo(() => resolveLayout(layout), [layout]);
  const [gridSortColumns, setGridSortColumns] = useState<readonly GridSortColumn[]>([]);
  const estimatedColumnWidths = useMemo(() => {
    const stride = Math.max(1, Math.floor(sourceRows.length / WIDTH_SAMPLE_LIMIT));
    const sample = sourceRows
      .filter((_, index) => index % stride === 0)
      .slice(0, WIDTH_SAMPLE_LIMIT);
    return new Map(columnOrder.map((column) => [
      column,
      estimateWidth([column, ...sample.map((row) => row.properties[column])]),
    ]));
  }, [columnOrder, sourceRows]);
  const sortedRows = useMemo(() => {
    const sorting = gridSortColumns.at(-1);
    if (!sorting) return sourceRows;
    const direction = sorting.direction === "DESC" ? -1 : 1;
    return [...sourceRows].sort((left, right) => direction * compareAttributeValues(
      left.properties[sorting.columnKey],
      right.properties[sorting.columnKey],
    ));
  }, [gridSortColumns, sourceRows]);
  const gridRows = useMemo<GridAttributeRow[]>(
    () => sortedRows.map((row, index) => ({ ...row, __rowNumber: index + 1 })),
    [sortedRows],
  );
  const gridColumns = useMemo<readonly GridColumn<GridAttributeRow>[]>(
    () => ["__rowNumber", ...visible].map((id) => {
      if (id === "__rowNumber") {
        return {
          key: id,
          name: "",
          width: 54,
          minWidth: 54,
          maxWidth: 54,
          frozen: "start",
          resizable: false,
          sortable: false,
          draggable: false,
          renderCell: ({ row }) => row.__rowNumber,
        };
      }
      return {
        key: id,
        name: id || t("table.unnamed"),
        width: estimatedColumnWidths.get(id) ?? 150,
        minWidth: 80,
        frozen: pins.get(id) ?? false,
        resizable: false,
        sortable: true,
        draggable: true,
        renderCell: ({ row }) => formatCell(row.properties[id]),
      };
    }),
    [estimatedColumnWidths, visible, pins, t],
  );
  useEffect(() => {
    onVisibleColumnOrderChange?.(visible);
  }, [onVisibleColumnOrderChange, visible]);

  const handleGridSortChange = useCallback((next: GridSortColumn[]) => {
    setGridSortColumns(next.slice(-1));
  }, []);
  const handleGridColumnReorder = useCallback((from: string, to: string) => {
    dispatch({ type: "move", from, to });
  }, []);
  const handleGridCellClick = useCallback(
    ({ row }: { row: GridAttributeRow }) => onSelect(row.id),
    [onSelect],
  );
  const getGridRowClass = useCallback(
    (row: GridAttributeRow) => row.id === selectedId ? "is-selected" : undefined,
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
              title={t("export.open")}
              onClick={(event) => onExport(event.currentTarget)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3v10m0 0 4-4m-4 4-4-4M5 15v4h14v-4" />
              </svg>
            </button>
          )}
          <ColumnManager layout={layout} dispatch={dispatch} visibleCount={visible.length} pins={pins} />
        </div>
      </div>

      <DataGrid
        ref={gridRef}
        className="react-table__grid"
        aria-label={t("table.title")}
        columns={gridColumns}
        rows={gridRows}
        rowKeyGetter={getGridRowKey}
        sortColumns={gridSortColumns}
        onSortColumnsChange={handleGridSortChange}
        onColumnsReorder={handleGridColumnReorder}
        onCellMouseDown={(_args, event) => event.preventGridDefault()}
        onCellClick={handleGridCellClick}
        rowClass={getGridRowClass}
        rowHeight={34}
        headerRowHeight={36}
        defaultColumnOptions={GRID_DEFAULT_COLUMN_OPTIONS}
      />
    </section>
  );
}
