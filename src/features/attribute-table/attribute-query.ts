import type { FeatureCollectionGeometry } from "../../domain/types";

export type AttributeQuery = {
  text: string;
  searchColumn: string;
};

export const emptyQuery: AttributeQuery = { text: "", searchColumn: "" };

const fold = (value: string) => value.normalize("NFC").toLowerCase();

export function selectFeatures(
  collection: FeatureCollectionGeometry,
  columns: readonly string[],
  query: AttributeQuery,
): FeatureCollectionGeometry {
  const text = fold(query.text.trim());
  if (!text) return collection;

  const fields = query.searchColumn ? [query.searchColumn] : columns;
  const features = collection.features.filter(({ properties }) =>
    properties && fields.some(field => {
      if (!Object.hasOwn(properties, field)) return false;
      const value = properties[field];
      return value != null && fold(String(value)).includes(text);
    }),
  );
  return { type: "FeatureCollection", features };
}
