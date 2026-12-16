import { useDeferredValue, useMemo, useState } from "react";
import type { FeatureCollectionGeometry } from "../../domain/types";
import { emptyQuery, selectFeatures, type AttributeQuery } from "./attribute-query";

const emptyCollection: FeatureCollectionGeometry = { type: "FeatureCollection", features: [] };

export function useAttributeQuery(
  collection: FeatureCollectionGeometry = emptyCollection,
  columns: readonly string[],
) {
  const [saved, setSaved] = useState(emptyQuery);
  const current = useMemo(() => ({
    ...saved,
    searchColumn: columns.includes(saved.searchColumn) ? saved.searchColumn : "",
  }), [saved, columns]);
  const applied = useDeferredValue(current);
  const result = useMemo(() => selectFeatures(collection, columns, applied), [collection, columns, applied]);

  return {
    current,
    update: (change: Partial<AttributeQuery>) => setSaved({ ...current, ...change }),
    reset: () => setSaved(emptyQuery),
    pending: applied !== current,
    result,
    total: collection.features.length,
  };
}
