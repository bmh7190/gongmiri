import { useMemo } from "react";
import type { SortColumn } from "react-data-grid";
import { compareAttributeValues, type AttributeRow } from "../../domain/attribute-rows";
import type { FeatureCollectionGeometry } from "../../domain/types";

export function sortGridRows(rows: AttributeRow[], sort?: SortColumn) {
  if (!sort) return rows;
  const direction = sort.direction === "DESC" ? -1 : 1;
  return [...rows].sort((left, right) => direction * compareAttributeValues(
    left.properties[sort.columnKey],
    right.properties[sort.columnKey],
  ));
}

export function useGridRows(collection: FeatureCollectionGeometry, sortColumns: readonly SortColumn[]) {
  const sourceRows = useMemo<AttributeRow[]>(() => collection.features.map((feature, index) => ({
    id: String(feature.id ?? `feature-${index}`),
    properties: feature.properties ?? {},
  })), [collection]);

  const sort = sortColumns.at(-1);
  const sortedRows = useMemo(() => sortGridRows(sourceRows, sort), [sourceRows, sort]);
  return { sourceRows, sortedRows };
}
