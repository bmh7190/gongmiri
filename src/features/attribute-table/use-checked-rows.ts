import { useCallback, useMemo, useState } from "react";
import type { FeatureCollectionGeometry, FeatureId } from "../../domain/types";

export function checkedRows(result: FeatureCollectionGeometry, ids: ReadonlySet<FeatureId>) {
  if (!ids.size) return [];
  return result.features.filter(feature => feature.id != null && ids.has(String(feature.id)));
}

export function useCheckedRows(result: FeatureCollectionGeometry) {
  // Store IDs only. A hidden row is never exported, even when switching to a Quick sample.
  const [ids, setIds] = useState(() => new Set<FeatureId>());
  const rows = useMemo(() => checkedRows(result, ids), [result, ids]);
  const toggle = useCallback((id: FeatureId) => {
    setIds(previous => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  return { ids, rows, toggle, clear: () => setIds(new Set()) };
}
