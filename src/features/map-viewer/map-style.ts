import type { ExpressionSpecification, Map } from "maplibre-gl";
import type { VisualizationConfig } from "../../domain/types";
import { CATEGORY_OTHER_COLOR } from "../../domain/visualization";
import { CLUSTER_CIRCLES, CLUSTER_LABELS, CLUSTER_POINTS, LINE, POINT, POLYGON_FILL } from "./map-layers";

export const buildColor = (
  visualization: VisualizationConfig,
  fallback: string,
): ExpressionSpecification | string => {
  if (
    visualization.colorMode === "category" &&
    visualization.categoryField &&
    visualization.categoryStops.length
  ) {
    const regular = visualization.categoryStops.filter((stop) => !stop.isOther);
    const other = visualization.categoryStops.find((stop) => stop.isOther)?.color
      ?? CATEGORY_OTHER_COLOR;
    return [
      "match",
      ["to-string", ["coalesce", ["get", visualization.categoryField], ""]],
      ...regular.flatMap((stop) => [stop.value, stop.color]),
      other,
    ] as ExpressionSpecification;
  }
  if (
    visualization.colorMode === "continuous" &&
    visualization.numericField &&
    visualization.numericStops.length > 0 &&
    visualization.numericDomain
  ) {
    if (visualization.numericStops.length === 1) return visualization.numericStops[0]!.color;
    return [
      "interpolate",
      ["linear"],
      ["coalesce", ["to-number", ["get", visualization.numericField]], visualization.numericDomain[0]],
      ...visualization.numericStops.flatMap((stop) => [stop.value, stop.color]),
    ] as ExpressionSpecification;
  }
  return fallback;
};

export function applyVisualization(map: Map, visualization: VisualizationConfig) {
  const color = buildColor(visualization, "#16a34a");
  const polygonColor = buildColor(visualization, "#38bdf8");
  const lineColor = buildColor(visualization, "#f97316");
  map.setPaintProperty(POINT, "circle-color", color);
  map.setPaintProperty(CLUSTER_POINTS, "circle-color", color);
  map.setPaintProperty(POLYGON_FILL, "fill-color", polygonColor);
  map.setPaintProperty(LINE, "line-color", lineColor);

  const sizeStops = visualization.pointSizeStops;
  const radius =
    visualization.pointSizeField && sizeStops && sizeStops.length >= 2
      ? [
          "interpolate",
          ["linear"],
          ["coalesce", ["to-number", ["get", visualization.pointSizeField]], sizeStops[0]!.value],
          ...sizeStops.flatMap((stop) => [stop.value, stop.radius]),
        ] as ExpressionSpecification
      : 4;
  map.setPaintProperty(POINT, "circle-radius", radius);
  map.setPaintProperty(CLUSTER_POINTS, "circle-radius", radius);

  const clusterVisibility = visualization.cluster ? "visible" : "none";
  const pointVisibility = visualization.cluster ? "none" : "visible";
  map.setLayoutProperty(POINT, "visibility", pointVisibility);
  map.setLayoutProperty(CLUSTER_CIRCLES, "visibility", clusterVisibility);
  map.setLayoutProperty(CLUSTER_LABELS, "visibility", clusterVisibility);
  map.setLayoutProperty(CLUSTER_POINTS, "visibility", clusterVisibility);
}
