import { expect, it } from "vitest";
import type { FeatureCollectionGeometry } from "../../domain/types";
import { checkedRows } from "../attribute-table/use-checked-rows";
import { exportFileName } from "./download-export";
import { buildExportPayload } from "./export-request";
import { exportRows } from "./export-scope";

const data: FeatureCollectionGeometry = {
  type: "FeatureCollection",
  features: [4, 7, 11, 15].map(id => ({ type: "Feature", id, properties: { id: id + 3 }, geometry: null })),
};
const filtered = { ...data, features: data.features.slice(1) };
const checked = checkedRows(filtered, new Set(["15", "4", "7"]));

it.each([
  ["all", [4, 7, 11, 15]],
  ["filtered", [7, 11, 15]],
  ["selected", [7, 15]],
] as const)("keeps source order and original IDs for %s CSV and GeoJSON", (scope, ids) => {
  const collection = exportRows(scope, data, filtered, checked);
  for (const format of ["csv", "geojson"] as const) {
    const payload = buildExportPayload({
      format, collection, fields: ["id"], coordinateTarget: "wgs84", sourceProjection: null,
    });
    const rows = payload.format === "csv" ? payload.rows : payload.collection.features;
    expect(rows.map(row => row.id)).toEqual(ids);
    expect(rows.map(row => row.properties?.id)).toEqual(ids.map(id => id + 3));
  }
});

it("never includes hidden IDs or substitutes the full collection for an empty scope", () => {
  expect(checkedRows(filtered, new Set(["4"]))).toEqual([]);
  expect(exportRows("selected", data, filtered, []).features).toEqual([]);
  expect(exportRows("filtered", data, undefined, []).features).toEqual([]);
});

it("distinguishes subsets without dropping the Quick sample suffix", () => {
  expect(exportFileName("map.zip", "quick", "csv", "selected")).toBe("map-sample-selected.csv");
  expect(exportFileName("map.zip", "quick", "geojson", "filtered")).toBe("map-sample-filtered.geojson");
  expect(exportFileName("map.zip", "full", "csv", "filtered")).toBe("map-filtered.csv");
});
