import type { GeoJSONSource, LngLat, Map, MapLayerMouseEvent } from "maplibre-gl";
import { computeBounds } from "../../domain/feature-collection";
import type { FeatureGeometry, FeatureId } from "../../domain/types";
import { CLUSTER_CIRCLES, CLUSTER_POINTS, CLUSTER_SOURCE, LINE, POINT, POLYGON_FILL } from "./map-layers";

const MOVE_DURATION_MS = 450;

type MapInteractions = {
  onSelect: (id: FeatureId) => void;
  showPopup: (position: LngLat, properties: Record<string, unknown>) => void;
};

export function registerMapInteractions(map: Map, { onSelect, showPopup }: MapInteractions) {
  const selectFeature = (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];
    if (!feature) return;
    if (feature.id != null) onSelect(String(feature.id));
    showPopup(event.lngLat, feature.properties ?? {});
  };

  for (const layer of [POLYGON_FILL, LINE, POINT, CLUSTER_POINTS]) {
    map.on("click", layer, selectFeature);
    map.on("mouseenter", layer, () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", layer, () => { map.getCanvas().style.cursor = ""; });
  }

  map.on("click", CLUSTER_CIRCLES, async (event) => {
    const clusterId = event.features?.[0]?.properties?.cluster_id;
    if (typeof clusterId !== "number") return;
    const source = map.getSource(CLUSTER_SOURCE) as GeoJSONSource | undefined;
    if (!source) return;
    const zoom = await source.getClusterExpansionZoom(clusterId);
    map.easeTo({ center: event.lngLat, zoom, duration: MOVE_DURATION_MS });
  });
}

export function focusGeometry(map: Map, geometry: FeatureGeometry["geometry"]) {
  if (!geometry) return;
  const bounds = computeBounds(geometry);
  if (!bounds) return;

  const [[minX, minY], [maxX, maxY]] = bounds;
  if (minX === maxX && minY === maxY) {
    map.easeTo({
      center: [minX, minY],
      zoom: Math.max(map.getZoom(), 10),
      duration: MOVE_DURATION_MS,
    });
    return;
  }
  map.fitBounds(bounds, { padding: 56, maxZoom: 14, duration: MOVE_DURATION_MS });
}
