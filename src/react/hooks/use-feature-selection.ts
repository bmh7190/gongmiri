import { useMemo, useState } from "react";
import { createFeatureLookup } from "../../domain/feature-collection";
import type { FeatureCollectionGeometry, FeatureId } from "../../domain/types";

export function useFeatureSelection(collection?: FeatureCollectionGeometry) {
  const [selected, select] = useState<FeatureId | null>(null);
  const lookup = useMemo(() => collection && createFeatureLookup(collection), [collection]);

  // Quick or a filter can hide the chosen row. Restore its ID when it becomes visible.
  const match = selected === null ? undefined : lookup?.(selected);
  const feature = match ?? collection?.features[0];
  return { feature, selectedId: feature?.id?.toString() ?? null, select };
}
