import { QUICK_PREVIEW_LIMIT } from "./prepare-dataset";
import type {
  CategoryStop,
  ColumnStat,
  FeatureCollectionGeometry,
  NumericSummary,
  SizeStop,
  VisualizationNumericScale,
} from "./types";

export const CATEGORY_PALETTE = [
  "#2563eb",
  "#16a34a",
  "#f97316",
  "#a855f7",
  "#dc2626",
  "#0f766e",
  "#4f46e5",
  "#d97706",
  "#059669",
  "#ea580c",
  "#7c3aed",
  "#db2777",
];

export const CATEGORY_OTHER_COLOR = "#94a3b8";

export const CONTINUOUS_PALETTE = [
  "#eff6ff",
  "#bfdbfe",
  "#60a5fa",
  "#2563eb",
  "#1d4ed8",
];

export const DEFAULT_POINT_SIZE_RANGE: [number, number] = [4, 18];

type NumericStopsResult = {
  stops: { value: number; color: string }[];
  domain: [number, number] | null;
};

type PointCollection = GeoJSON.FeatureCollection<GeoJSON.Point>;

export const buildCategoryStops = (
  collection: FeatureCollectionGeometry,
  field: string,
  limit = CATEGORY_PALETTE.length,
): CategoryStop[] => {
  const counts = new Map<string, number>();
  let total = 0;

  for (const feature of collection.features ?? []) {
    const value = feature.properties?.[field];
    if (value === null || value === undefined) continue;
    const key = String(value).trim();
    if (!key) continue;
    total += 1;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  if (!total || !counts.size) return [];

  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const picks = sorted.slice(0, limit);
  const stops: CategoryStop[] = picks.map(([value, count], index) => ({
    value,
    count,
    ratio: count / total,
    color:
      CATEGORY_PALETTE[index % CATEGORY_PALETTE.length] ?? CATEGORY_PALETTE[0]!,
  }));

  const used = stops.reduce((acc, stop) => acc + stop.count, 0);
  if (used < total) {
    stops.push({
      value: "기타",
      count: total - used,
      ratio: (total - used) / total,
      color: CATEGORY_OTHER_COLOR,
      isOther: true,
    });
  }

  return stops;
};

export function buildNumericStops(
  collection: FeatureCollectionGeometry,
  column: string | Pick<ColumnStat, "name" | "numericSummary">,
  scale: VisualizationNumericScale,
  palette = CONTINUOUS_PALETTE,
): NumericStopsResult {
  if (scale === "equal") {
    // A field name alone requires one pass. The viewer already has the range.
    const range = typeof column === "string" ? numericRange(collection, column) : column.numericSummary;
    if (!range) return { stops: [], domain: null };
    const domain: [number, number] = [range.min, range.max];
    return { stops: buildEqualStops(domain, palette), domain };
  }

  const field = typeof column === "string" ? column : column.name;
  const values: number[] = [];
  forEachNumericValue(collection, field, value => values.push(value));
  values.sort((a, b) => a - b);
  if (!values.length) return { stops: [], domain: null };
  return {
    stops: buildQuantileStops(values, palette),
    domain: [values[0], values[values.length - 1]],
  };
}

export function buildPointSizeStops(
  summary: NumericSummary | null | undefined,
  range: [number, number],
): SizeStop[] | null {
  if (!summary || summary.min === summary.max) return null;
  return [
    { value: summary.min, radius: range[0] },
    { value: summary.max, radius: range[1] },
  ];
}

// Count individual points before sampling so large MultiPoints cannot bypass the cap.
export function extractPointCollection(
  collection: FeatureCollectionGeometry,
  limit = QUICK_PREVIEW_LIMIT,
): PointCollection {
  const points: PointCollection = { type: "FeatureCollection", features: [] };
  let total = 0;
  for (const { geometry } of collection.features) {
    if (geometry?.type === "Point") total++;
    if (geometry?.type === "MultiPoint") total += geometry.coordinates.length;
  }
  const count = Math.min(total, limit);
  if (count <= 0) return points;
  const stride = total / count;
  let offset = 0;
  let next = 0;
  for (const { geometry, properties, id } of collection.features) {
    if (geometry?.type !== "Point" && geometry?.type !== "MultiPoint") continue;
    const end = offset + (geometry.type === "Point" ? 1 : geometry.coordinates.length);
    while (next < end && points.features.length < count) {
      const coordinates = geometry.type === "Point"
        ? geometry.coordinates : geometry.coordinates[next - offset];
      points.features.push({ type: "Feature", geometry: { type: "Point", coordinates }, properties, id });
      next = Math.floor(points.features.length * stride);
    }
    offset = end;
    if (points.features.length === count) break;
  }
  return points;
}

function forEachNumericValue(
  collection: FeatureCollectionGeometry,
  field: string,
  visit: (value: number) => void,
) {
  for (const feature of collection.features) {
    const value = feature.properties?.[field];
    if (value === null || value === undefined) continue;
    const numeric = Number(value);
    if (Number.isFinite(numeric)) visit(numeric);
  }
}

function numericRange(collection: FeatureCollectionGeometry, field: string) {
  let min = Infinity;
  let max = -Infinity;
  forEachNumericValue(collection, field, value => {
    min = Math.min(min, value);
    max = Math.max(max, value);
  });
  return min === Infinity ? null : { min, max };
}

const buildEqualStops = (
  domain: [number, number],
  palette: string[],
): { value: number; color: string }[] => {
  const [min, max] = domain;
  if (min === max) {
    return [{ value: min, color: palette[palette.length - 1]! }];
  }
  const steps = palette.length - 1 || 1;
  const interval = (max - min) / steps;
  return palette.map((color, index) => ({
    color,
    value: min + interval * index,
  }));
};

const buildQuantileStops = (
  values: number[],
  palette: string[],
): { value: number; color: string }[] => {
  if (values.length === 0) return [];
  if (values.length === 1) {
    return [{ value: values[0]!, color: palette[palette.length - 1]! }];
  }
  const divisor = palette.length - 1 || 1;
  const stops = palette.map((color, index) => ({
    color,
    value: quantile(values, index / divisor),
  }));
  // MapLibre interpolation requires strictly increasing inputs.
  return stops.filter((stop, i) => i === 0 || stop.value > stops[i - 1]!.value);
};

const quantile = (values: number[], percentile: number): number => {
  if (values.length === 0) return 0;
  if (values.length === 1) return values[0]!;
  const clamped = clamp(percentile, 0, 1);
  const position = (values.length - 1) * clamped;
  const base = Math.floor(position);
  const rest = position - base;
  const lower = values[base]!;
  const upper = values[Math.min(base + 1, values.length - 1)]!;
  return lower + (upper - lower) * rest;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);
