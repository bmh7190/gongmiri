import { QUICK_PREVIEW_LIMIT } from "./prepare-dataset";
import type {
  CategoryStop,
  ColumnStat,
  FeatureCollectionGeometry,
  NumericStop,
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

export const NEUTRAL_COLOR = "#94a3b8";

export const CONTINUOUS_PALETTE = [
  "#eff6ff",
  "#bfdbfe",
  "#60a5fa",
  "#2563eb",
  "#1d4ed8",
];

export const DEFAULT_POINT_SIZE_RANGE: [number, number] = [4, 18];

type NumericStopsResult = {
  stops: NumericStop[];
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
      color: NEUTRAL_COLOR,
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
    const stops = buildStops(domain, palette, t => interpolate(range.min, range.max, t));
    return { stops, domain };
  }

  const field = typeof column === "string" ? column : column.name;
  const values: number[] = [];
  forEachNumericValue(collection, field, value => values.push(value));
  values.sort((a, b) => a - b);
  if (!values.length) return { stops: [], domain: null };
  const domain: [number, number] = [values[0], values[values.length - 1]];
  const stops = buildStops(domain, palette, t => {
    const position = (values.length - 1) * t;
    const lower = Math.floor(position);
    return interpolate(values[lower], values[lower + 1], position - lower);
  });
  return { stops, domain };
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
    if (typeof value === "number" && Number.isFinite(value)) visit(value);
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

function interpolate(min: number, max: number, fraction: number) {
  const span = max - min;
  return Number.isFinite(span)
    ? min + span * fraction
    : min * (1 - fraction) + max * fraction;
}

// MapLibre requires strictly increasing inputs. Ties can also occur when
// adjacent large numbers have no representable intermediate value.
function buildStops(
  [min, max]: [number, number],
  palette: string[],
  interiorValue: (fraction: number) => number,
): NumericStop[] {
  if (!palette.length) return [];
  const last = palette.length - 1;
  if (min === max || last === 0) return [{ value: min, color: palette[last] }];

  const stops = [{ value: min, color: palette[0] }];
  for (let i = 1; i < last; i++) {
    const value = interiorValue(i / last);
    if (value > stops[stops.length - 1].value && value < max) {
      stops.push({ value, color: palette[i] });
    }
  }
  stops.push({ value: max, color: palette[last] });
  return stops;
}
