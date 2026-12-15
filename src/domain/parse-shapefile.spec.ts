import { describe, expect, it } from "vitest";
import type { Geometry } from "geojson";
import { createShpBuffer } from "./test-fixtures";
import { parseShapefileGeometries } from "./parse-shapefile";

const createMultiPolygonShpBuffer = (): ArrayBuffer => {
  const rings = [
    [[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]],
    [[3, 3], [3, 4], [4, 4], [4, 3], [3, 3]],
  ];
  const points = rings.flat();
  const contentBytes = 4 + 32 + 4 + 4 + rings.length * 4 + points.length * 16;
  const bytes = new ArrayBuffer(100 + 8 + contentBytes);
  const view = new DataView(bytes);

  view.setInt32(0, 9994, false);
  view.setInt32(24, bytes.byteLength / 2, false);
  view.setInt32(28, 1000, true);
  view.setInt32(32, 5, true);
  view.setFloat64(36, 0, true);
  view.setFloat64(44, 0, true);
  view.setFloat64(52, 4, true);
  view.setFloat64(60, 4, true);

  view.setInt32(100, 1, false);
  view.setInt32(104, contentBytes / 2, false);
  view.setInt32(108, 5, true);
  view.setFloat64(112, 0, true);
  view.setFloat64(120, 0, true);
  view.setFloat64(128, 4, true);
  view.setFloat64(136, 4, true);
  view.setInt32(144, rings.length, true);
  view.setInt32(148, points.length, true);

  let partOffset = 152;
  let pointStart = 0;
  for (const ring of rings) {
    view.setInt32(partOffset, pointStart, true);
    partOffset += 4;
    pointStart += ring.length;
  }

  let pointOffset = 152 + rings.length * 4;
  for (const [x, y] of points) {
    view.setFloat64(pointOffset, x, true);
    view.setFloat64(pointOffset + 8, y, true);
    pointOffset += 16;
  }
  return bytes;
};

describe("Shapefile geometry parsing", () => {
  const wgs84 = "+proj=longlat +datum=WGS84 +no_defs +type=crs";

  it.each<[string, Geometry]>([
    ["Point", { type: "Point", coordinates: [127, 37] }],
    ["LineString", {
      type: "LineString",
      coordinates: [[127, 37], [128, 38]],
    }],
    ["Polygon", {
      type: "Polygon",
      coordinates: [[[127, 37], [128, 37], [128, 38], [127, 37]]],
    }],
  ])("preserves %s geometry", async (expectedType, geometry) => {
    const shpBuffer = await createShpBuffer(geometry);
    const parsed = parseShapefileGeometries(shpBuffer, wgs84);
    expect(parsed[0]?.type).toBe(expectedType);
  });

  it("parses disjoint polygon parts as a MultiPolygon", () => {
    const parsed = parseShapefileGeometries(
      createMultiPolygonShpBuffer(),
      wgs84,
    );
    const geometry = parsed[0];
    expect(geometry?.type).toBe("MultiPolygon");
    if (geometry?.type !== "MultiPolygon") {
      throw new Error("Expected MultiPolygon geometry");
    }
    expect(geometry.coordinates).toHaveLength(2);
  });

  it("rejects a truncated SHP buffer", () => {
    expect(() => parseShapefileGeometries(new ArrayBuffer(12), wgs84))
      .toThrow();
  });
});
