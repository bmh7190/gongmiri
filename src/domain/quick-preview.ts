import type { FeatureCollectionGeometry } from "./types";
import { createSampleIndices } from "./quick-shapefile";

export const QUICK_PREVIEW_LIMIT = 25_000;

export function createQuickPreview(
  collection: FeatureCollectionGeometry,
  target = QUICK_PREVIEW_LIMIT,
): FeatureCollectionGeometry {
  if (collection.features.length <= target) return collection;
  const indices = createSampleIndices(collection.features.length, target);
  return { type: "FeatureCollection", features: indices.map(index => collection.features[index]) };
}
