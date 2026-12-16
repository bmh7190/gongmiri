import { expect, it, vi } from "vitest";
import type { Map as MapLibreMap } from "maplibre-gl";
import { focusGeometry, registerMapInteractions } from "./map-interactions";
import { CLUSTER_CIRCLES, CLUSTER_POINTS, CLUSTER_SOURCE, LINE, POINT, POLYGON_FILL } from "./map-layers";

const position = { lng: 127, lat: 38 };

function setupMap() {
  const canvas = { style: { cursor: "" } };
  const source = { getClusterExpansionZoom: vi.fn().mockResolvedValue(12) };
  const handlers = new Map<string, (event: unknown) => void | Promise<void>>();
  const map = {
    on: (event: string, layer: string, handler: (event: unknown) => void) => {
      handlers.set(event + "/" + layer, handler);
    },
    getCanvas: () => canvas,
    getSource: (id: string) => id === CLUSTER_SOURCE ? source : undefined,
    getZoom: vi.fn().mockReturnValue(6),
    easeTo: vi.fn(),
    fitBounds: vi.fn(),
  } as unknown as MapLibreMap;
  const onSelect = vi.fn();
  const showPopup = vi.fn();
  registerMapInteractions(map, { onSelect, showPopup });

  function emit(event: string, layer: string, features: unknown[] = []) {
    const handler = handlers.get(event + "/" + layer);
    if (!handler) throw new Error("No handler for " + event + " on " + layer);
    return handler({ lngLat: position, features });
  }
  return { map, source, canvas, emit, onSelect, showPopup };
}

it.each([POINT, LINE, POLYGON_FILL, CLUSTER_POINTS])("selects features and restores the cursor on %s", layer => {
  const { emit, canvas, onSelect, showPopup } = setupMap();
  emit("mouseenter", layer);
  expect(canvas.style.cursor).toBe("pointer");
  emit("click", layer, [{ id: 0, properties: { name: "A" } }, { id: 1 }]);
  expect(onSelect).toHaveBeenCalledExactlyOnceWith("0");
  expect(showPopup).toHaveBeenCalledExactlyOnceWith(position, { name: "A" });
  emit("mouseleave", layer);
  expect(canvas.style.cursor).toBe("");
});

it("ignores empty clicks and still shows properties for a feature without an ID", () => {
  const { emit, onSelect, showPopup } = setupMap();
  emit("click", POINT);
  expect(showPopup).not.toHaveBeenCalled();
  emit("click", POINT, [{}]);
  expect(onSelect).not.toHaveBeenCalled();
  expect(showPopup).toHaveBeenCalledExactlyOnceWith(position, {});
});

it("zooms to the cluster expansion level without selecting a feature", async () => {
  const { map, source, emit, onSelect, showPopup } = setupMap();
  await emit("click", CLUSTER_CIRCLES, [{ properties: { cluster_id: "1" } }]);
  await emit("click", CLUSTER_CIRCLES, [{ properties: { cluster_id: 0 } }]);
  expect(source.getClusterExpansionZoom).toHaveBeenCalledExactlyOnceWith(0);
  expect(map.easeTo).toHaveBeenCalledExactlyOnceWith({ center: position, zoom: 12, duration: 450 });
  expect(onSelect).not.toHaveBeenCalled();
  expect(showPopup).not.toHaveBeenCalled();
});

it.each([[6, 10], [12, 12]])("centers a point starting at zoom %i", (current, expected) => {
  const { map } = setupMap();
  vi.mocked(map.getZoom).mockReturnValue(current);
  focusGeometry(map, { type: "Point", coordinates: [127, 38] });
  expect(map.easeTo).toHaveBeenCalledExactlyOnceWith({ center: [127, 38], zoom: expected, duration: 450 });
  expect(map.fitBounds).not.toHaveBeenCalled();
});

it("leaves the camera alone for missing or empty geometry", () => {
  const { map } = setupMap();
  focusGeometry(map, null);
  focusGeometry(map, { type: "MultiPoint", coordinates: [] });
  expect(map.fitBounds).not.toHaveBeenCalled();
  expect(map.easeTo).not.toHaveBeenCalled();
});

const ring = [[1, 2], [2, 4], [3, 2], [1, 2]];
it.each([
  { type: "LineString" as const, coordinates: ring },
  { type: "Polygon" as const, coordinates: [ring] },
])("fits the bounds of a $type", geometry => {
  const { map } = setupMap();
  focusGeometry(map, geometry);
  expect(map.fitBounds).toHaveBeenCalledExactlyOnceWith(
    [[1, 2], [3, 4]],
    { padding: 56, maxZoom: 14, duration: 450 },
  );
  expect(map.easeTo).not.toHaveBeenCalled();
});
