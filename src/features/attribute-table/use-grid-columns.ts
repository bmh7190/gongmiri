import { useMemo } from "react";
import type { Column as GridColumn } from "react-data-grid";
import type { AttributeRow } from "../../domain/attribute-rows";
import type { TableState } from "./use-table-state";
import { estimateWidth, formatCell } from "./cell-format";

const WIDTH_SAMPLE_LIMIT = 400;

// Sample the unsorted rows so changing the sort never changes column widths.
export function estimateColumnWidths(sourceRows: readonly AttributeRow[], columnOrder: readonly string[]) {
  const size = Math.min(sourceRows.length, WIDTH_SAMPLE_LIMIT);
  const sample = Array.from({ length: size }, (_, index) =>
    sourceRows[Math.floor(index * sourceRows.length / size)],
  );
  return new Map(columnOrder.map((column) => [
    column,
    estimateWidth([column, ...sample.map((row) => row.properties[column])]),
  ]));
}

export function useGridColumns(
  sourceRows: readonly AttributeRow[],
  { columnOrder, visible, pins }: TableState,
  unnamedColumn: string,
  renderRowNumber: GridColumn<AttributeRow>["renderCell"],
) {
  const widths = useMemo(() => estimateColumnWidths(sourceRows, columnOrder), [sourceRows, columnOrder]);
  return useMemo<readonly GridColumn<AttributeRow>[]>(() => {
    let counterKey = "__rowNumber";
    while (columnOrder.includes(counterKey)) counterKey += "_";
    const counter: GridColumn<AttributeRow> = {
      key: counterKey,
      name: "",
      width: 92,
      minWidth: 92,
      maxWidth: 92,
      frozen: "start",
      resizable: false,
      sortable: false,
      draggable: false,
      renderCell: renderRowNumber,
    };
    const attributes = visible.map<GridColumn<AttributeRow>>((id) => ({
      key: id,
      name: id || unnamedColumn,
      width: widths.get(id) ?? 150,
      minWidth: 80,
      frozen: pins.get(id) ?? false,
      resizable: false,
      sortable: true,
      draggable: true,
      renderCell: ({ row }) => formatCell(row.properties[id]),
    }));
    return [counter, ...attributes];
  }, [columnOrder, widths, visible, pins, unnamedColumn, renderRowNumber]);
}
