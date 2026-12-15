import type { ExpressionSpecification, Map } from "maplibre-gl";
import type { VisualizationConfig } from "../../domain/types";
import { NEUTRAL_COLOR } from "../../domain/visualization";
import { CLUSTER_CIRCLES, CLUSTER_LABELS, CLUSTER_POINTS, LINE, POINT, POLYGON_FILL } from "./map-layers";

const DEFAULT_RADIUS = 4;

// Guard before interpolation so null, absent fields and blank text never become zero.
function numericPaint(
  field: string,
  stops: [number, number | string][],
  missing: number | string,
): ExpressionSpecification {
  const value: ExpressionSpecification = ["get", field];
  const paint = stops.length === 1
    ? stops[0][1]
    : ["interpolate", ["linear"], ["number", value], ...stops.flat()];
  return ["case", ["==", ["typeof", value], "number"], paint, missing] as ExpressionSpecification;
}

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
      ?? NEUTRAL_COLOR;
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
    return numericPaint(
      visualization.numericField,
      visualization.numericStops.map(stop => [stop.value, stop.color]),
      NEUTRAL_COLOR,
    );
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

  const { pointSizeField, pointSizeStops } = visualization;
  const radius = pointSizeField && pointSizeStops?.length
    ? numericPaint(pointSizeField, pointSizeStops.map(stop => [stop.value, stop.radius]), DEFAULT_RADIUS)
    : DEFAULT_RADIUS;
  map.setPaintProperty(POINT, "circle-radius", radius);
  map.setPaintProperty(CLUSTER_POINTS, "circle-radius", radius);

  const clusterVisibility = visualization.cluster ? "visible" : "none";
  const pointVisibility = visualization.cluster ? "none" : "visible";
  map.setLayoutProperty(POINT, "visibility", pointVisibility);
  map.setLayoutProperty(CLUSTER_CIRCLES, "visibility", clusterVisibility);
  map.setLayoutProperty(CLUSTER_LABELS, "visibility", clusterVisibility);
  map.setLayoutProperty(CLUSTER_POINTS, "visibility", clusterVisibility);
}
