import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource } from "maplibre-gl";
import type {
  FeatureCollectionGeometry,
  FeatureGeometry,
  FeatureId,
  VisualizationConfig,
} from "../../domain/types";
import { extractPointCollection } from "../../domain/visualization";
import { computeBounds } from "../../domain/feature-collection";
import {
  createTileSet,
  registerTileProtocol,
  releaseTileSet,
} from "./tile-protocol";
import { TILE_MAX_ZOOM } from "./tile-constants";
import { addDataLayers, CLUSTER_SOURCE, SELECTED_SOURCE_ID, SOURCE_ID } from "./map-layers";
import { focusGeometry, registerMapInteractions } from "./map-interactions";
import { applyVisualization } from "./map-style";
import { createFeaturePopup } from "./map-popup";

const STYLE_URL = "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";

const EMPTY: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

type UseMapLibreOptions = {
  collection: FeatureCollectionGeometry | null;
  selectedFeature?: FeatureGeometry;
  onSelect: (id: FeatureId) => void;
  popupTitle: string;
  visualization: VisualizationConfig;
};

export const useMapLibre = ({
  collection,
  selectedFeature,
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
  const selectedId = selectedFeature?.id;
  const lastSelection = useRef({ collection, selectedId });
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

      registerMapInteractions(map, {
        onSelect: id => onSelectRef.current(id),
        showPopup: (position, properties) => {
          popupRef.current?.remove();
          popupRef.current = createFeaturePopup(map, position, popupTitleRef.current, properties);
        },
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
    popupRef.current?.remove();
    popupRef.current = null;
    const nextTiles = createTileSet(collection);
    source?.setTiles?.([nextTiles.url]);
    releaseTileSet(tileKeyRef.current);
    tileKeyRef.current = nextTiles.key;
    const bounds = computeBounds(collection);
    if (bounds) {
      map.fitBounds(bounds, { padding: 44, maxZoom: 14, duration: 650 });
    }
  }, [collection, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const source = map.getSource(CLUSTER_SOURCE) as GeoJSONSource | undefined;
    source?.setData(visualization.cluster && collection ? extractPointCollection(collection) : EMPTY);
  }, [ready, collection, visualization.cluster]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    applyVisualization(map, visualization);
  }, [ready, visualization]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const source = map.getSource(SELECTED_SOURCE_ID) as GeoJSONSource | undefined;
    const feature = selectedFeature;
    source?.setData(
      feature?.geometry
        ? { type: "FeatureCollection", features: [{ ...feature, geometry: feature.geometry }] }
        : EMPTY,
    );
    // A new result set should keep the full extent even if the focused row changed.
    const previous = lastSelection.current;
    lastSelection.current = { collection, selectedId };
    if (previous.collection === collection && previous.selectedId !== selectedId && feature) {
      focusGeometry(map, feature.geometry);
    }
  }, [ready, collection, selectedId, selectedFeature]);

  return { containerRef, ready, error };
};
