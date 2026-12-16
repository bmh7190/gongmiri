import { useCallback, useMemo, useState } from "react";
import type { SortColumn } from "react-data-grid";
import type { ColumnStat, FeatureCollectionGeometry } from "../../domain/types";
import { useCheckedRows } from "./use-checked-rows";
import { useAttributeQuery } from "./use-attribute-query";
import { reconcileLayout, resolveLayout, updateLayout, type ColumnAction, type ColumnLayout } from "./column-layout";

export type TableState = ReturnType<typeof useTableState>;

// ResultPanels stays mounted while the same ZIP is being parsed again.
// Only retain preferences here, not the previous rows or feature collection.
export function useTableState(columns?: ColumnStat[], collection?: FeatureCollectionGeometry) {
  const [savedLayout, setLayout] = useState<ColumnLayout>();
  const [sort, setSort] = useState<SortColumn>();
  const columnOrder = useMemo(
    () => columns?.length
      ? columns.map(column => column.name).filter(Boolean)
      : Object.keys(collection?.features[0]?.properties ?? {}),
    [columns, collection],
  );
  const query = useAttributeQuery(collection, columnOrder, columns);
  const checked = useCheckedRows(query.result);
  const layout = useMemo(() => reconcileLayout(savedLayout, columnOrder), [savedLayout, columnOrder]);
  const { visible, pins } = useMemo(() => resolveLayout(layout), [layout]);
  const dispatch = useCallback((action: ColumnAction) => {
    setLayout(previous => updateLayout(reconcileLayout(previous, columnOrder), action));
  }, [columnOrder]);

  const sortColumns = useMemo(
    () => sort && columnOrder.includes(sort.columnKey) ? [sort] : [],
    [sort, columnOrder],
  );
  const onSortColumnsChange = useCallback((next: SortColumn[]) => setSort(next.at(-1)), []);

  return { query, checked, columnOrder, layout, dispatch, visible, pins, sortColumns, onSortColumnsChange };
}
