import { useMemo, useState } from "react";
import { createFeatureLookup } from "../../domain/feature-collection";
import type { FeatureCollectionGeometry, FeatureId } from "../../domain/types";

export function useFeatureSelection(collection?: FeatureCollectionGeometry) {
  const [selected, select] = useState<FeatureId | null>(null);
  const lookup = useMemo(() => collection && createFeatureLookup(collection), [collection]);

  // Quick can omit the chosen row. Keep its ID so Full can restore it.
  const match = selected === null ? undefined : lookup?.(selected);
  const feature = match ?? collection?.features[0];
  return { feature, selectedId: feature?.id?.toString() ?? null, select };
}
