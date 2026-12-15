import type { Geometry, Position } from "geojson";
import type { FeatureCollectionGeometry, FeatureGeometry, FeatureId } from "./types";

// Row IDs are separate from DBF attributes, which can be missing or repeated across layers.
export function ensureFeatureIds(collection: FeatureCollectionGeometry) {
  collection.features.forEach((feature, index) => {
    feature.id ??= index + 1;
  });
  return collection;
}

// Full datasets have contiguous one-based IDs. Only sparse previews need a separate index.
export function createFeatureLookup({ features }: FeatureCollectionGeometry) {
  if (features.every((feature, row) => feature.id === row + 1)) {
    return (id: FeatureId) => features[Number(id) - 1];
  }
  const index = new Map<FeatureId, FeatureGeometry>();
  for (const feature of features) index.set(String(feature.id), feature);
  return (id: FeatureId) => index.get(id);
}

export const visitGeometry = (
  geometry: Geometry,
  visit: (position: Position) => void,
) => {
  switch (geometry.type) {
    case "Point":
      visit(geometry.coordinates);
      break;
    case "MultiPoint":
    case "LineString":
      geometry.coordinates.forEach(visit);
      break;
    case "MultiLineString":
    case "Polygon":
      geometry.coordinates.forEach((ring) => ring.forEach(visit));
      break;
    case "MultiPolygon":
      geometry.coordinates.forEach((polygon) =>
        polygon.forEach((ring) => ring.forEach(visit)),
      );
      break;
    case "GeometryCollection":
      geometry.geometries.forEach((child) => visitGeometry(child, visit));
      break;
  }
};

export const computeBounds = (
  collection: FeatureCollectionGeometry,
): [[number, number], [number, number]] | null => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const feature of collection.features ?? []) {
    if (!feature.geometry) continue;
    visitGeometry(feature.geometry, (position) => {
      const [x, y] = position;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      minX = Math.min(minX, x!);
      minY = Math.min(minY, y!);
      maxX = Math.max(maxX, x!);
      maxY = Math.max(maxY, y!);
    });
  }

  return Number.isFinite(minX)
    ? [[minX, minY], [maxX, maxY]]
    : null;
};
