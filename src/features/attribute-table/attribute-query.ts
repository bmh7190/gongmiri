import { isEmptyAttribute } from "../../domain/attribute-rows";
import type { FeatureCollectionGeometry } from "../../domain/types";

type AttributeFilter = {
  filterColumn: string;
  presence: "any" | "empty" | "filled";
  min: string;
  max: string;
};

export type AttributeQuery = AttributeFilter & {
  text: string;
  searchColumn: string;
};

export const emptyFilter: AttributeFilter = { filterColumn: "", presence: "any", min: "", max: "" };
export const emptyQuery: AttributeQuery = { text: "", searchColumn: "", ...emptyFilter };

const fold = (value: string) => value.normalize("NFC").toLowerCase();

function bound(input: string, fallback: number) {
  const text = input.trim();
  if (!text) return fallback;
  const number = Number(text);
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) && Number.isFinite(number)
    ? number : NaN;
}

export function rangeError({ min, max }: AttributeFilter) {
  const lower = bound(min, -Infinity);
  const upper = bound(max, Infinity);
  if (Number.isNaN(lower) || Number.isNaN(upper)) return "invalidNumber";
  if (lower > upper) return "reversedRange";
  return null;
}

function property(properties: Record<string, unknown> | null, field: string) {
  return properties && Object.hasOwn(properties, field) ? properties[field] : undefined;
}

export function selectFeatures(
  collection: FeatureCollectionGeometry,
  columns: readonly string[],
  query: AttributeQuery,
): FeatureCollectionGeometry {
  const text = fold(query.text.trim());
  const { filterColumn, presence } = query;
  const range = Boolean(query.min.trim() || query.max.trim());
  const filter = filterColumn && (presence !== "any" || range);
  if (!text && !filter) return collection;

  const fields = query.searchColumn ? [query.searchColumn] : columns;
  const min = bound(query.min, -Infinity);
  const max = bound(query.max, Infinity);
  const features = collection.features.filter(({ properties }) => {
    if (filter) {
      const value = property(properties, filterColumn);
      if (presence !== "any" && isEmptyAttribute(value) !== (presence === "empty")) return false;
      if (range && !(typeof value === "number" && Number.isFinite(value) && value >= min && value <= max)) {
        return false;
      }
    }
    return !text || fields.some(field => {
      const value = property(properties, field);
      return value != null && fold(String(value)).includes(text);
    });
  });
  return { type: "FeatureCollection", features };
}
