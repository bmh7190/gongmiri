import type { Geometry, Position } from "geojson";
import type { FeatureCollectionGeometry, FeatureGeometry, FeatureId } from "./types";

// Sampling and deleted records can both leave gaps in the one-based IDs.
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
  source: FeatureCollectionGeometry | Geometry,
): [[number, number], [number, number]] | null => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  function include([x, y]: Position) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }

  if (source.type === "FeatureCollection") {
    for (const feature of source.features) {
      if (feature.geometry) visitGeometry(feature.geometry, include);
    }
  } else {
    visitGeometry(source, include);
  }

  return Number.isFinite(minX)
    ? [[minX, minY], [maxX, maxY]]
    : null;
};

// Only update existing boxes on newly parsed or exported data. Reprojection preserves Z.
export function refreshBounds(output: Geometry | FeatureGeometry | FeatureCollectionGeometry) {
  if (!output.bbox) return;
  const source = output.type === "Feature" ? output.geometry : output;
  const bounds = source && computeBounds(source);
  if (!bounds) {
    delete output.bbox;
    return;
  }
  const [[minX, minY], [maxX, maxY]] = bounds;
  output.bbox = output.bbox.length === 6
    ? [minX, minY, output.bbox[2], maxX, maxY, output.bbox[5]]
    : [minX, minY, maxX, maxY];
}
