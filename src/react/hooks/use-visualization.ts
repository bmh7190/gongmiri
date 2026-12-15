import { useMemo, useState } from "react";
import type { ParsedDataset, VisualizationConfig, VisualizationSettings } from "../../domain/types";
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

export function useVisualization(dataset?: ParsedDataset) {
  const [settings, setSettings] = useState(createDefaultVisualization);
  const { colorMode, categoryField, numericField, numericScale, pointSizeField } = settings;
  const collection = dataset?.collection;
  const columns = dataset?.result.columns;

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

  const hasPoints = dataset?.result.geometryTypes.some(
    (type) => type === "Point" || type === "MultiPoint",
  ) ?? false;

  function update(change: Partial<VisualizationSettings>) {
    setSettings((current) => ({ ...current, ...change }));
  }
  return { visualization, hasPoints, update };
}
