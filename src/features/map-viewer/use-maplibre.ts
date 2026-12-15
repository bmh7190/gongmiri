import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import type {
  FeatureCollectionGeometry,
  FeatureId,
  VisualizationConfig,
} from "../../domain/types";
import { extractPointCollection } from "../../domain/visualization";
import { computeBounds } from "../../domain/feature-collection";
import { createQuickPreview } from "../../domain/quick-preview";
import {
  createTileSet,
  registerTileProtocol,
  releaseTileSet,
} from "./tile-protocol";
import { TILE_MAX_ZOOM } from "./tile-constants";
import {
  addDataLayers, CLUSTER_CIRCLES, CLUSTER_POINTS, CLUSTER_SOURCE,
  LINE, POINT, POLYGON_FILL, SELECTED_SOURCE_ID, SOURCE_ID,
} from "./map-layers";
import { applyVisualization } from "./map-style";
import { createPopupContent } from "./map-popup";

const STYLE_URL = "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";

const EMPTY: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

type UseMapLibreOptions = {
  collection: FeatureCollectionGeometry | null;
  selectedId: FeatureId | null;
  onSelect: (id: FeatureId) => void;
  popupTitle: string;
  visualization: VisualizationConfig;
};

export const useMapLibre = ({
  collection,
  selectedId,
  onSelect,
  popupTitle,
  visualization,
}: UseMapLibreOptions) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const tileKeyRef = useRef<string | null>(null);
  const onSelectRef = useRef(onSelect);
  const popupTitleRef = useRef(popupTitle);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const lastSelectedRef = useRef(selectedId);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    onSelectRef.current = onSelect;
    popupTitleRef.current = popupTitle;
  }, [onSelect, popupTitle]);

  useEffect(() => {
    if (!containerRef.current) return;
    registerTileProtocol();
    const initialTiles = createTileSet(EMPTY);
    tileKeyRef.current = initialTiles.key;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: [127.0276, 37.4979],
      zoom: 5,
      attributionControl: false,
    });
    mapRef.current = map;
    let styleLoaded = false;
    const styleTimeout = window.setTimeout(() => {
      if (!styleLoaded) setError("Basemap style loading timed out.");
    }, 12_000);
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "top-right");
    map.addControl(new maplibregl.AttributionControl({ compact: true }));

    map.on("error", (event) => {
      if (!styleLoaded && event.error) setError(event.error.message);
    });
    map.on("load", () => {
      styleLoaded = true;
      window.clearTimeout(styleTimeout);
      setError("");
      map.addSource(SOURCE_ID, {
        type: "vector",
        tiles: [initialTiles.url],
        minzoom: 0,
        maxzoom: TILE_MAX_ZOOM,
      });
      map.addSource(SELECTED_SOURCE_ID, { type: "geojson", data: EMPTY });
      map.addSource(CLUSTER_SOURCE, {
        type: "geojson",
        data: EMPTY,
        cluster: true,
        clusterMaxZoom: 11,
        clusterRadius: 50,
      });
      addDataLayers(map);

      const click = (event: MapLayerMouseEvent) => {
        const feature = event.features?.[0];
        const id = feature?.id;
        if (id !== undefined && id !== null) onSelectRef.current(String(id));
        if (feature) {
          popupRef.current?.remove();
          popupRef.current = new maplibregl.Popup({
            closeButton: true,
            closeOnMove: false,
            maxWidth: "340px",
          })
            .setLngLat(event.lngLat)
            .setDOMContent(
              createPopupContent(
                popupTitleRef.current,
                feature.properties ?? {},
              ),
            )
            .addTo(map);
        }
      };
      for (const layer of [POLYGON_FILL, LINE, POINT, CLUSTER_POINTS]) {
        map.on("click", layer, click);
        map.on("mouseenter", layer, () => { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", layer, () => { map.getCanvas().style.cursor = ""; });
      }
      map.on("click", CLUSTER_CIRCLES, async (event) => {
        const clusterId = event.features?.[0]?.properties?.cluster_id;
        if (typeof clusterId !== "number") return;
        const source = map.getSource(CLUSTER_SOURCE) as GeoJSONSource | undefined;
        if (!source) return;
        const zoom = await source.getClusterExpansionZoom(clusterId);
        map.easeTo({ center: event.lngLat, zoom, duration: 450 });
      });
      setReady(true);
    });

    return () => {
      window.clearTimeout(styleTimeout);
      popupRef.current?.remove();
      popupRef.current = null;
      map.remove();
      releaseTileSet(tileKeyRef.current);
      mapRef.current = null;
      tileKeyRef.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !collection) return;
    const source = map.getSource(SOURCE_ID) as
      | (maplibregl.VectorTileSource & { setTiles?: (tiles: string[]) => void })
      | undefined;
    const nextTiles = createTileSet(collection);
    source?.setTiles?.([nextTiles.url]);
    releaseTileSet(tileKeyRef.current);
    tileKeyRef.current = nextTiles.key;
    const clusterSource = map.getSource(CLUSTER_SOURCE) as GeoJSONSource | undefined;
    const clusterCollection =
      collection.features.length > 25_000
        ? createQuickPreview(collection, 25_000)
        : collection;
    clusterSource?.setData(extractPointCollection(clusterCollection));

    const bounds = computeBounds(collection);
    if (bounds) {
      map.fitBounds(bounds, { padding: 44, maxZoom: 14, duration: 650 });
    }
  }, [collection, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    applyVisualization(map, visualization);
  }, [ready, visualization]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const source = map.getSource(SELECTED_SOURCE_ID) as GeoJSONSource | undefined;
    const feature = collection?.features.find(
      (candidate) => String(candidate.id ?? "") === selectedId,
    );
    source?.setData(
      feature?.geometry
        ? { type: "FeatureCollection", features: [{ ...feature, geometry: feature.geometry }] }
        : EMPTY,
    );
    const selectionChanged = lastSelectedRef.current !== selectedId;
    lastSelectedRef.current = selectedId;
    if (selectionChanged && feature) {
      const bounds = computeBounds({
        type: "FeatureCollection",
        features: [feature],
      });
      if (bounds) {
        const [[minX, minY], [maxX, maxY]] = bounds;
        if (minX === maxX && minY === maxY) {
          map.easeTo({
            center: [minX, minY],
            zoom: Math.max(map.getZoom(), 10),
            duration: 450,
          });
        } else {
          map.fitBounds(bounds, { padding: 56, maxZoom: 14, duration: 450 });
        }
      }
    }
  }, [collection, ready, selectedId]);

  return { containerRef, ready, error };
};
