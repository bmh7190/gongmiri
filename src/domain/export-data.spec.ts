import { expect, it } from "vitest";
import { createCsv, prepareExportCollection } from "./export-data";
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
