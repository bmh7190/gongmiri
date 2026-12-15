import type { Map, FilterSpecification } from "maplibre-gl";
import { TILE_LAYER_NAME } from "./tile-constants";

export const SOURCE_ID = "gongmiri-react-data";
export const SELECTED_SOURCE_ID = "gongmiri-react-selection";
export const POLYGON_FILL = "gongmiri-react-polygons";
const POLYGON_LINE = "gongmiri-react-polygon-lines";
export const LINE = "gongmiri-react-lines";
export const POINT = "gongmiri-react-points";
const SELECTED_POLYGON = "gongmiri-react-selected-polygons";
const SELECTED_LINE = "gongmiri-react-selected-lines";
const SELECTED_POINT = "gongmiri-react-selected-points";
export const CLUSTER_SOURCE = "gongmiri-react-clusters";
export const CLUSTER_CIRCLES = "gongmiri-react-cluster-circles";
export const CLUSTER_LABELS = "gongmiri-react-cluster-labels";
export const CLUSTER_POINTS = "gongmiri-react-cluster-points";

export const addDataLayers = (map: Map) => {
  const geometryFilter = (type: "Polygon" | "LineString" | "Point") =>
    ["==", ["geometry-type"], type] as FilterSpecification;

  map.addLayer({
    id: POLYGON_FILL,
    type: "fill",
    source: SOURCE_ID,
    "source-layer": TILE_LAYER_NAME,
    filter: geometryFilter("Polygon"),
    paint: { "fill-color": "#38bdf8", "fill-opacity": 0.28 },
  });
  map.addLayer({
    id: POLYGON_LINE,
    type: "line",
    source: SOURCE_ID,
    "source-layer": TILE_LAYER_NAME,
    filter: geometryFilter("Polygon"),
    paint: { "line-color": "#0369a1", "line-width": 1.25 },
  });
  map.addLayer({
    id: LINE,
    type: "line",
    source: SOURCE_ID,
    "source-layer": TILE_LAYER_NAME,
    filter: geometryFilter("LineString"),
    paint: { "line-color": "#f97316", "line-width": 1.5 },
  });
  map.addLayer({
    id: POINT,
    type: "circle",
    source: SOURCE_ID,
    "source-layer": TILE_LAYER_NAME,
    filter: geometryFilter("Point"),
    paint: {
      "circle-color": "#16a34a",
      "circle-radius": 4,
      "circle-stroke-color": "#f8fafc",
      "circle-stroke-width": 1,
    },
  });
  map.addLayer({
    id: CLUSTER_CIRCLES,
    type: "circle",
    source: CLUSTER_SOURCE,
    filter: ["has", "point_count"],
    layout: { visibility: "none" },
    paint: {
      "circle-color": ["step", ["get", "point_count"], "#60a5fa", 50, "#2563eb", 200, "#1d4ed8"],
      "circle-radius": ["step", ["get", "point_count"], 16, 50, 22, 200, 28],
      "circle-stroke-color": "#1e3a8a",
      "circle-stroke-width": 1,
    },
  });
  map.addLayer({
    id: CLUSTER_LABELS,
    type: "symbol",
    source: CLUSTER_SOURCE,
    filter: ["has", "point_count"],
    layout: {
      visibility: "none",
      "text-field": ["get", "point_count_abbreviated"],
      "text-size": 12,
    },
    paint: { "text-color": "#fff" },
  });
  map.addLayer({
    id: CLUSTER_POINTS,
    type: "circle",
    source: CLUSTER_SOURCE,
    filter: ["!", ["has", "point_count"]],
    layout: { visibility: "none" },
    paint: {
      "circle-color": "#16a34a",
      "circle-radius": 4,
      "circle-stroke-color": "#f8fafc",
      "circle-stroke-width": 1,
    },
  });

  map.addLayer({
    id: SELECTED_POLYGON,
    type: "fill",
    source: SELECTED_SOURCE_ID,
    filter: geometryFilter("Polygon"),
    paint: { "fill-color": "#db2777", "fill-opacity": 0.4 },
  });
  map.addLayer({
    id: SELECTED_LINE,
    type: "line",
    source: SELECTED_SOURCE_ID,
    filter: geometryFilter("LineString"),
    paint: { "line-color": "#be185d", "line-width": 3 },
  });
  map.addLayer({
    id: SELECTED_POINT,
    type: "circle",
    source: SELECTED_SOURCE_ID,
    filter: geometryFilter("Point"),
    paint: {
      "circle-color": "#db2777",
      "circle-radius": 7,
      "circle-stroke-color": "#831843",
      "circle-stroke-width": 2,
    },
  });
};
