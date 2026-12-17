import type { FeatureCollectionGeometry, FeatureGeometry } from "../../domain/types";

export type ExportScope = "all" | "filtered" | "selected";

export function exportRows(
  scope: ExportScope,
  collection: FeatureCollectionGeometry,
  filtered: FeatureCollectionGeometry | undefined,
  checked: FeatureGeometry[],
): FeatureCollectionGeometry {
  if (scope === "all") return collection;
  if (scope === "filtered" && filtered) return filtered;
  // A missing subset must never expand to the whole dataset.
  return { type: "FeatureCollection", features: scope === "selected" ? checked : [] };
}
