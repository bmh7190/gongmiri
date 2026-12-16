import { useMemo, useState } from "react";
import type { ColumnStat, ParsedDataset, VisualizationConfig, VisualizationSettings } from "../../domain/types";
import {
  buildCategoryStops,
  buildNumericStops,
  buildPointSizeStops,
  DEFAULT_POINT_SIZE_RANGE,
} from "../../domain/visualization";

const createDefaultVisualization = (): VisualizationSettings => ({
  colorMode: "default",
  categoryField: null,
  numericField: null,
  numericScale: "quantile",
  pointSizeField: null,
  pointSizeRange: DEFAULT_POINT_SIZE_RANGE,
  cluster: false,
});

// Keep preferences across re-parses, but only apply options available in the current result.
export function resolveVisualizationSettings(
  saved: VisualizationSettings,
  columns: Pick<ColumnStat, "name" | "dataType">[],
  hasPoints: boolean,
): VisualizationSettings {
  const numeric = new Set(columns.filter(column => column.dataType === "number").map(column => column.name));
  return {
    ...saved,
    colorMode: saved.colorMode === "continuous" && !numeric.size ? "default" : saved.colorMode,
    categoryField: columns.some(column => column.name === saved.categoryField) ? saved.categoryField : null,
    numericField: saved.numericField && numeric.has(saved.numericField) ? saved.numericField : null,
    pointSizeField: hasPoints && saved.pointSizeField && numeric.has(saved.pointSizeField) ? saved.pointSizeField : null,
    cluster: hasPoints && saved.cluster,
  };
}

export function useVisualization(dataset?: ParsedDataset) {
  const [preferences, setPreferences] = useState(createDefaultVisualization);
  const collection = dataset?.collection;
  const columns = dataset?.result.columns;
  const hasPoints = dataset?.result.geometryTypes.some(
    (type) => type === "Point" || type === "MultiPoint",
  ) ?? false;
  const settings = useMemo(
    () => resolveVisualizationSettings(preferences, columns ?? [], hasPoints),
    [preferences, columns, hasPoints],
  );
  const { colorMode, categoryField, numericField, numericScale, pointSizeField } = settings;

  const categoryStops = useMemo(
    () => collection && colorMode === "category" && categoryField
      ? buildCategoryStops(collection, categoryField) : [],
    [collection, colorMode, categoryField],
  );
  const numeric = useMemo(() => {
    if (!collection || colorMode !== "continuous" || !numericField) {
      return { stops: [], domain: null };
    }
    const column = columns?.find(item => item.name === numericField);
    return column ? buildNumericStops(collection, column, numericScale) : { stops: [], domain: null };
  }, [collection, columns, colorMode, numericField, numericScale]);

  const visualization = useMemo<VisualizationConfig>(() => {
    const summary = columns?.find((column) => column.name === pointSizeField)?.numericSummary;
    return {
      ...settings,
      categoryStops,
      numericStops: numeric.stops,
      numericDomain: numeric.domain,
      pointSizeStops: buildPointSizeStops(summary, settings.pointSizeRange),
    };
  }, [settings, columns, pointSizeField, categoryStops, numeric]);

  function update(change: Partial<VisualizationSettings>) {
    setPreferences((current) => ({ ...current, ...change }));
  }
  return { visualization, hasPoints, update };
}
