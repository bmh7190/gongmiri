import { useDeferredValue, useMemo, useState } from "react";
import type { ColumnStat, FeatureCollectionGeometry } from "../../domain/types";
import { emptyFilter, emptyQuery, rangeError, selectFeatures, type AttributeQuery } from "./attribute-query";

const emptyCollection: FeatureCollectionGeometry = { type: "FeatureCollection", features: [] };

export function useAttributeQuery(
  collection: FeatureCollectionGeometry = emptyCollection,
  columns: readonly string[],
  stats?: ColumnStat[],
) {
  const [saved, setSaved] = useState(emptyQuery);
  const numeric = stats?.some(column =>
    column.name === saved.filterColumn && column.numericSummary !== null,
  ) ?? false;
  const current = useMemo(() => {
    const searchColumn = columns.includes(saved.searchColumn) ? saved.searchColumn : "";
    if (!columns.includes(saved.filterColumn)) return { ...saved, searchColumn, ...emptyFilter };
    if (!numeric || saved.presence === "empty") return { ...saved, searchColumn, min: "", max: "" };
    return { ...saved, searchColumn };
  }, [saved, columns, numeric]);
  const applied = useDeferredValue(current);
  const result = useMemo(() => selectFeatures(collection, columns, applied), [collection, columns, applied]);

  return {
    current,
    numeric,
    error: rangeError(current),
    update: (change: Partial<AttributeQuery>) => setSaved({ ...current, ...change }),
    reset: () => setSaved(emptyQuery),
    pending: applied !== current,
    result,
    total: collection.features.length,
  };
}
