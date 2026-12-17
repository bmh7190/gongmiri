import { expect, it, vi } from "vitest";
import { computeBounds, createFeatureLookup } from "../../domain/feature-collection";
import { extractPointCollection } from "../../domain/visualization";
import type { FeatureCollectionGeometry } from "../../domain/types";
import { emptyQuery, selectFeatures } from "../attribute-table/attribute-query";
import { createTileSet, registerTileProtocol, releaseTileSet } from "./tile-protocol";

const { register, encode } = vi.hoisted(() => ({
  register: vi.fn(),
  encode: vi.fn(() => new Uint8Array()),
}));
vi.mock("maplibre-gl", () => ({ addProtocol: register }));
vi.mock("vt-pbf", () => ({ default: { fromGeojsonVt: encode } }));

const source: FeatureCollectionGeometry = {
  type: "FeatureCollection",
  features: [
    { type: "Feature", id: 3, geometry: { type: "Point", coordinates: [127, 37] }, properties: { x: "a" } },
    { type: "Feature", id: 9, geometry: { type: "Point", coordinates: [128, 38] }, properties: { x: "b" } },
    { type: "Feature", id: 12, geometry: null, properties: { x: "b" } },
  ],
};

it("keeps original row IDs in the filtered tile and cluster while retaining null geometry rows", async () => {
  const result = selectFeatures(source, ["x"], { ...emptyQuery, text: "b" });
  expect(result.features.map(row => row.id)).toEqual([9, 12]);
  expect(createFeatureLookup(result)("3")).toBeUndefined();
  expect(createFeatureLookup(result)("12")).toBe(source.features[2]);
  expect(computeBounds(result)).toEqual([[128, 38], [128, 38]]);
  expect(extractPointCollection(result).features.map(point => point.id)).toEqual([9]);

  registerTileProtocol();
  const tile = createTileSet(result);
  try {
    const read = register.mock.calls[0][1];
    await read({ url: tile.url.replace("{z}/{x}/{y}", "0/0/0") });
    expect(encode).toHaveBeenCalledWith({
      gongmiri: expect.objectContaining({ features: [expect.objectContaining({ id: 9 })] }),
    });
  } finally {
    releaseTileSet(tile.key);
  }
});

it("clears selection candidates and map bounds when all rows are hidden", () => {
  const result = selectFeatures(source, ["x"], { ...emptyQuery, text: "none" });
  expect(createFeatureLookup(result)("9")).toBeUndefined();
  expect(computeBounds(result)).toBeNull();
  expect(extractPointCollection(result).features).toEqual([]);
});
