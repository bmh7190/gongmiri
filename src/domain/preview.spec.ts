import { expect, it } from "vitest";
import { createFeatureLookup } from "./feature-collection";
import { allocateSamples } from "./quick-shapefile";
import type { FeatureCollectionGeometry } from "./types";
import { buildPointSizeStops, extractPointCollection } from "./visualization";

const collection: FeatureCollectionGeometry = {
  type: "FeatureCollection",
  features: [
    { type: "Feature", id: 1, properties: {}, geometry: null },
    { type: "Feature", id: 2, properties: {}, geometry: { type: "Point", coordinates: [0, 0] } },
    {
      type: "Feature", id: 3, properties: {},
      geometry: { type: "MultiPoint", coordinates: [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0]] },
    },
  ],
};

it("caps the number of individual points and retains MultiPoint row IDs", () => {
  const sample = extractPointCollection(collection, 3).features;
  expect(sample.map(({ id }) => id)).toEqual([2, 3, 3]);
  expect(sample.map(({ geometry }) => geometry.coordinates[0])).toEqual([0, 2, 4]);
  expect(extractPointCollection(collection).features).toHaveLength(6);
});

it("uses direct lookup on full rows and handles gaps in Quick", () => {
  const full = createFeatureLookup(collection);
  expect(full("2")).toBe(collection.features[1]);
  const sparse = createFeatureLookup({ ...collection, features: collection.features.slice(1) });
  expect(sparse("2")).toBe(full("2"));
  expect(sparse("1")).toBeUndefined();
});

it("respects one shared Quick limit even with tiny and empty layers", () => {
  expect(allocateSamples([100000, 1, 0, 1], 25000)).toEqual([24998, 1, 0, 1]);
  expect(allocateSamples([3, 1], 100)).toEqual([3, 1]);
  expect(allocateSamples([1, 1, 1, 1], 2).reduce((sum, n) => sum + n, 0)).toBe(2);
});

it("reuses the numeric summary and skips constant columns", () => {
  expect(buildPointSizeStops({ min: 1, max: 10, mean: 5 }, [4, 8]))
    .toEqual([{ value: 1, radius: 4 }, { value: 10, radius: 8 }]);
  expect(buildPointSizeStops({ min: 1, max: 1, mean: 1 }, [4, 8])).toBeNull();
});
