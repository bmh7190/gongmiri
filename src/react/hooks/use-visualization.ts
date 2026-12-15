import { useMemo, useState } from "react";
import type { FeatureCollectionGeometry, VisualizationConfig, VisualizationSettings } from "../../domain/types";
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

export function useVisualization(collection?: FeatureCollectionGeometry) {
  const [visualizationSettings, setVisualizationSettings] = useState(createDefaultVisualization);
  const visualization = useMemo<VisualizationConfig>(() => {
    const categoryStops =
      collection && visualizationSettings.categoryField
        ? buildCategoryStops(collection, visualizationSettings.categoryField)
        : [];
    const numeric =
      collection && visualizationSettings.numericField
        ? buildNumericStops(
            collection,
            visualizationSettings.numericField,
            visualizationSettings.numericScale,
          )
        : { stops: [], domain: null };
    const pointSizeStops =
      collection && visualizationSettings.pointSizeField
        ? buildPointSizeStops(
            collection,
            visualizationSettings.pointSizeField,
            visualizationSettings.pointSizeRange,
          )
        : null;
    return {
      ...visualizationSettings,
      categoryStops,
      numericStops: numeric.stops,
      numericDomain: numeric.domain,
      pointSizeStops,
    };
  }, [collection, visualizationSettings]);
  const hasPoints = useMemo(
    () =>
      collection?.features.some((feature) =>
        feature.geometry?.type === "Point" || feature.geometry?.type === "MultiPoint"
      ) ?? false,
    [collection],
  );

  function update(change: Partial<VisualizationSettings>) {
    setVisualizationSettings((current) => ({ ...current, ...change }));
  }
  return { visualization, hasPoints, update };
}
