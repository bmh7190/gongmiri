import { describe, expect, it } from "vitest";
import { createCsv, prepareExportCollection } from "./export-data";
import { collection } from "./test-fixtures";
import { csvPayload } from "./export-protocol";
import { getSridOption } from "./srid";
import type { FeatureCollectionGeometry } from "./types";

const data: FeatureCollectionGeometry = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature", id: 1,
      geometry: { type: "LineString", coordinates: [[127, 38, 42], [127, 37, 50]] },
      properties: { name: 'a,"b"' },
    },
    { type: "Feature", id: 2, geometry: null, properties: { score: 9 } },
  ],
};

it("sends only attributes to the CSV worker and keeps the chosen order for missing fields", () => {
  const payload = csvPayload(data, ["score", "name"]);
  if (payload.format !== "csv") throw new Error("Expected CSV");
  expect(payload.rows[0]).not.toHaveProperty("geometry");
  expect(createCsv(payload.rows, payload.fields))
    .toBe('\uFEFFfeature_id,score,name\r\n1,,"a,""b"""\r\n2,9,');
});

it("preserves a source feature_id column without duplicating the header", () => {
  const row = { id: 1, properties: { feature_id: "road-5" } };
  expect(createCsv([row], ["feature_id"])).toBe("\uFEFFgongmiri_feature_id,feature_id\r\n1,road-5");
});

it("projects a line without mutating its original positions or elevation", () => {
  const output = prepareExportCollection(data, ["name"], getSridOption(5186)!.proj4);
  const line = output.features[0].geometry;
  if (line?.type !== "LineString") throw new Error("Expected line");
  expect(line.coordinates[0]).toEqual([200000, 600000, 42]);
  expect(line.coordinates[1][1]).toBeCloseTo(489012.95569, 1);
  expect(data.features[0].geometry).toMatchObject({ coordinates: [[127, 38, 42], [127, 37, 50]] });
});

it("refreshes feature and nested geometry bounds without dropping elevation or changing the original", () => {
  const source: FeatureCollectionGeometry = {
    type: "FeatureCollection", bbox: [127, 37, 127, 38],
    features: [{
      type: "Feature", properties: {}, bbox: [127, 37, 127, 38],
      geometry: {
        type: "GeometryCollection", bbox: [127, 37, 127, 38],
        geometries: [
          { type: "Point", coordinates: [127, 38, 42], bbox: [127, 38, 42, 127, 38, 42] },
          { type: "Point", coordinates: [127, 37, 50] },
        ],
      },
    }],
  };
  const before = structuredClone(source);
  const output = prepareExportCollection(source, [], getSridOption(5186)!.proj4);
  const [feature] = output.features;
  if (feature.geometry?.type !== "GeometryCollection") throw new Error("Expected a geometry collection");
  expect(feature.bbox?.map(Math.round)).toEqual([200000, 489013, 200000, 600000]);
  expect(output.bbox).toEqual(feature.bbox);
  expect(feature.geometry.bbox).toEqual(feature.bbox);
  expect(feature.geometry.geometries[0].bbox).toEqual([200000, 600000, 42, 200000, 600000, 42]);
  expect(feature.geometry.geometries[1]).not.toHaveProperty("bbox");
  expect(source).toEqual(before);
});

it("omits stale projected bounds when a feature has no geometry", () => {
  const source: FeatureCollectionGeometry = {
    type: "FeatureCollection", bbox: [127, 37, 127, 38],
    features: [{ type: "Feature", properties: {}, geometry: null, bbox: [127, 37, 127, 38] }],
  };
  const output = prepareExportCollection(source, [], getSridOption(5186)!.proj4);
  expect(output).not.toHaveProperty("bbox");
  expect(output.features[0]).not.toHaveProperty("bbox");
  expect(prepareExportCollection(source, [], null)).toEqual(source);
});

describe("data exports", () => {
  it("exports all displayed rows as Excel-friendly CSV", () => {
    const source = collection(3);
    const csv = createCsv(source.features, ["value", "group"]);
    expect(csv.split("\r\n")).toHaveLength(4);
    expect(csv.startsWith("\uFEFFfeature_id,value,group")).toBe(true);
    expect(csv).toContain("1,1,odd");
  });

  it("keeps selected fields and restores source coordinates", () => {
    const source: FeatureCollectionGeometry = {
      type: "FeatureCollection",
      features: [{
        type: "Feature",
        geometry: { type: "Point", coordinates: [127, 38] },
        properties: { name: "origin", hidden: "remove" },
      }],
    };
    const projection = getSridOption(5186)?.proj4;
    if (!projection) throw new Error("Missing EPSG:5186 definition");

    const exported = prepareExportCollection(source, ["name"], projection);
    const feature = exported.features[0];
    expect(feature?.properties).toEqual({ name: "origin" });
    expect(feature?.geometry?.type).toBe("Point");
    if (feature?.geometry?.type !== "Point") throw new Error("Expected Point");
    expect(feature.geometry.coordinates[0]).toBeCloseTo(200_000, 1);
    expect(feature.geometry.coordinates[1]).toBeCloseTo(600_000, 1);
  });

  it("exports properties in the current table column order", () => {
    const source: FeatureCollectionGeometry = {
      type: "FeatureCollection",
      features: [{
        type: "Feature",
        id: "feature-1",
        geometry: { type: "Point", coordinates: [127, 38] },
        properties: { name: "Seoul", category: "capital", score: 100 },
      }],
    };

    const prepared = prepareExportCollection(source, ["score", "name"], null);
    expect(Object.keys(prepared.features[0]?.properties ?? {})).toEqual(["score", "name"]);
    expect(createCsv(prepared.features, ["score", "name"])).toContain("feature_id,score,name");
  });
});
