import type { CsvRow } from "./export-protocol";
import type { FeatureCollectionGeometry, FeatureId } from "./types";
import proj4 from "proj4";
import type { Geometry, Position } from "geojson";

const WGS84 = "+proj=longlat +datum=WGS84 +no_defs +type=crs";

export const selectExportCollection = (
  collection: FeatureCollectionGeometry,
  ids: Iterable<FeatureId> | null,
): FeatureCollectionGeometry => {
  if (ids === null) return collection;
  const selected = new Set(ids);
  return {
    type: "FeatureCollection",
    features: collection.features.filter((feature) =>
      selected.has(String(feature.id)),
    ),
  };
};

type Project = (position: Position) => Position;

function createProjector(target: string): Project {
  const transform = proj4(WGS84, target);
  return ([x, y, ...rest]) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return [x, y, ...rest];
    const [nextX, nextY] = transform.forward([x, y]);
    return [nextX, nextY, ...rest];
  };
}

function transformGeometry(geometry: Geometry, project: Project): Geometry {
  const line = (positions: Position[]) => positions.map(project);
  const polygon = (rings: Position[][]) => rings.map(line);
  switch (geometry.type) {
    case "Point":
      return { ...geometry, coordinates: project(geometry.coordinates) };
    case "MultiPoint":
    case "LineString":
      return { ...geometry, coordinates: line(geometry.coordinates) };
    case "MultiLineString":
    case "Polygon":
      return { ...geometry, coordinates: polygon(geometry.coordinates) };
    case "MultiPolygon":
      return { ...geometry, coordinates: geometry.coordinates.map(polygon) };
    case "GeometryCollection":
      return { ...geometry, geometries: geometry.geometries.map((child) => transformGeometry(child, project)) };
  }
}

export const prepareExportCollection = (
  collection: FeatureCollectionGeometry,
  fields: string[],
  targetProjection: string | null,
): FeatureCollectionGeometry => {
  const project = targetProjection ? createProjector(targetProjection) : null;
  return {
    type: "FeatureCollection",
    features: collection.features.map((feature) => ({
      ...feature,
      geometry: project && feature.geometry
        ? transformGeometry(feature.geometry, project)
        : feature.geometry,
      properties: Object.fromEntries(
        fields.flatMap((name) => Object.prototype.hasOwnProperty.call(
          feature.properties ?? {},
          name,
        ) ? [[name, feature.properties?.[name]]] : []),
      ),
    })),
  };
};

const csvValue = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

const escapeCsv = (value: unknown): string => {
  const text = csvValue(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function createCsv(features: CsvRow[], fields: string[]): string {
  // Keep the table order even if a column is absent in the first layer.
  const idColumn = fields.includes("feature_id") ? "gongmiri_feature_id" : "feature_id";
  const header = [idColumn, ...fields].map(escapeCsv).join(",");
  const rows = features.map(({ id, properties }) => [
    escapeCsv(id),
    ...fields.map((field) => escapeCsv(properties && Object.hasOwn(properties, field) ? properties[field] : null)),
  ].join(","));
  return "\uFEFF" + [header, ...rows].join("\r\n");
}

export const createGeoJson = (
  collection: FeatureCollectionGeometry,
): string => JSON.stringify(collection, null, 2);
