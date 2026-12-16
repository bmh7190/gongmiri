import { expect, it } from "vitest";
import { collection } from "../../domain/test-fixtures";
import { buildExportPayload } from "./export-request";

const data = collection(2);
const fields = ["group", "value"];
const projection = "+proj=utm +zone=52 +datum=WGS84 +units=m";

it("sends only row IDs and properties for CSV, in the requested field order", () => {
  const payload = buildExportPayload({
    format: "csv", collection: data, fields, coordinateTarget: "source", sourceProjection: projection,
  });
  expect(payload).toEqual({
    format: "csv",
    fields: ["group", "value"],
    rows: data.features.map(({ id, properties }) => ({ id, properties })),
  });
});

it.each([
  ["wgs84", projection, null],
  ["source", projection, projection],
  ["source", null, null],
] as const)("prepares GeoJSON for %s with projection %s", (coordinateTarget, sourceProjection, expected) => {
  const payload = buildExportPayload({
    format: "geojson", collection: data, fields, coordinateTarget, sourceProjection,
  });
  expect(payload).toEqual({ format: "geojson", fields, collection: data, targetProjection: expected });
});
