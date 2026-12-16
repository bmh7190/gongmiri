import { describe, expect, it } from "vitest";
import { createFeatureLookup } from "./feature-collection";
import { collection as makeCollection, createShapefileLayer } from "./test-fixtures";
import { allocateSamples, planDataset, shouldUseQuickMode } from "./prepare-dataset";
import { parseShapefileGeometries } from "./parse-shapefile";
import { indexDbf, parseDbfProperties } from "./parse-dbf";
import { createSampleIndices, inspectShapefileScale, sampleShapefileLayer } from "./quick-shapefile";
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

describe("quick previews", () => {
  it("selects active records by their physical row numbers", async () => {
    const { shp, shx, dbf } = await createShapefileLayer(makeCollection(6));
    const header = new DataView(dbf);
    const start = header.getUint16(8, true);
    const stride = header.getUint16(10, true);
    for (const row of [0, 3]) header.setUint8(start + row * stride, 0x2a);

    const index = indexDbf(dbf);
    expect(inspectShapefileScale(shp, shx, "points", index.isDeleted))
      .toEqual({ physicalRecordCount: 6, activeCoordinateCount: 4 });
    expect(index.activeRecordCount).toBe(4);
    expect(index.activeIndices).toEqual([1, 2, 4, 5]);
    const sample = sampleShapefileLayer(shp, shx, 2, index.activeIndices);
    expect(sample.selectedIndices).toEqual([1, 4]);
    expect(parseDbfProperties(index, undefined, "auto", sample.selectedIndices).map(row => row.value))
      .toEqual([1, 4]);
  });

  it("samples the requested number across the full collection", () => {
    expect(createSampleIndices(30, 10)).toEqual([0, 3, 6, 9, 12, 15, 18, 21, 24, 27]);
  });

  it("applies the same Quick budget across layers and preserves original totals", () => {
    const sizes = [
      { activeRecordCount: 29999, activeCoordinateCount: 50000 },
      { activeRecordCount: 1, activeCoordinateCount: 0 },
    ];
    const result = planDataset(sizes, { mode: "quick", allowAutoQuick: false, fileBytes: 1 });
    expect(result).toEqual({ mode: "quick", totalFeatures: 30000, coordinateCount: 50000, targetRecordCounts: [24999, 1] });
  });

  it("checks each threshold independently", () => {
    expect(shouldUseQuickMode({ fileBytes: 100 * 1024 * 1024, features: 1, coordinates: 1 })).toBe(true);
    expect(shouldUseQuickMode({ fileBytes: 1, features: 100_000, coordinates: 1 })).toBe(true);
    expect(shouldUseQuickMode({ fileBytes: 1, features: 1, coordinates: 500_000 })).toBe(true);
    expect(shouldUseQuickMode({ fileBytes: 1, features: 1, coordinates: 4 })).toBe(false);
  });

  it("applies automatic Quick only when initial auto selection is allowed", () => {
    const sizes = [{ activeRecordCount: 3, activeCoordinateCount: 3 }];
    const input = { mode: "full", fileBytes: 100 * 1024 * 1024 } as const;
    const auto = planDataset(sizes, { ...input, allowAutoQuick: true });
    const manual = planDataset(sizes, { ...input, allowAutoQuick: false });
    expect(auto.mode).toBe("quick");
    expect(manual.mode).toBe("full");
  });

  it("samples SHP and matching DBF records before geometry parsing", async () => {
    const layer = await createShapefileLayer(makeCollection(100));
    expect(inspectShapefileScale(layer.shp, layer.shx)).toEqual({
      physicalRecordCount: 100,
      activeCoordinateCount: 100,
    });

    const sampled = sampleShapefileLayer(layer.shp, layer.shx, 10);
    const geometries = parseShapefileGeometries(sampled.shp);
    const properties = parseDbfProperties(layer.dbf, "UTF-8", "utf-8", sampled.selectedIndices);
    expect(sampled.selectedIndices).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90]);
    expect(geometries).toHaveLength(10);
    expect(properties).toHaveLength(10);
    expect(properties[0]?.value).toBe(0);
    expect(properties[9]?.value).toBe(90);
  });
});
