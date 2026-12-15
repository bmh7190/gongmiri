import { describe, expect, it } from "vitest";
import { createShpBuffer } from "./test-fixtures";
import { detectSridFromPrj, getSridOption } from "./srid";
import { parseShapefileGeometries } from "./parse-shapefile";

describe("coordinate systems", () => {
  it("detects an EPSG authority code from PRJ text", () => {
    expect(detectSridFromPrj('PROJCS["Korea 2000",AUTHORITY["EPSG","5179"]]'))
      .toBe(5179);
  });

  it.each([
    ["KGD_2002_Korea_Unified_CS", 5179],
    ["Korean_1985_Modified_Korea_Central_Belt_Jeju", 5175],
    ["Korea 2000 / Central Belt", 5181],
    ["Korea 2000 / East Belt", 5183],
    ["Korea 2000 / Central Belt 2010", 5186],
  ])("detects the named belt %s", (name, expected) => {
    expect(detectSridFromPrj(`PROJCS["${name}"]`)).toBe(expected);
  });

  it("converts a manually selected Web Mercator source exactly once", async () => {
    const longitude = 127;
    const latitude = 37;
    const x = longitude * 20037508.34 / 180;
    const yDegrees = Math.log(Math.tan((90 + latitude) * Math.PI / 360))
      / (Math.PI / 180);
    const y = yDegrees * 20037508.34 / 180;
    const shpBuffer = await createShpBuffer({
      type: "Point",
      coordinates: [x, y],
    });
    const geometries = parseShapefileGeometries(
      shpBuffer,
      "+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +no_defs +type=crs",
    );
    const point = geometries[0];
    expect(point?.type).toBe("Point");
    if (point?.type !== "Point") throw new Error("Expected Point geometry");
    expect(point.coordinates[0]).toBeCloseTo(longitude, 5);
    expect(point.coordinates[1]).toBeCloseTo(latitude, 5);
  });

  it.each([
    [4326, [127, 38], [127, 38]],
    [5179, [1_000_000, 2_000_000], [127.5, 38]],
    [5186, [200_000, 600_000], [127, 38]],
  ] as const)("converts EPSG:%i coordinates to WGS84", async (code, source, expected) => {
    const option = getSridOption(code);
    if (!option) throw new Error(`Missing EPSG:${code} definition`);
    const shpBuffer = await createShpBuffer({
      type: "Point",
      coordinates: [...source],
    });
    const geometries = parseShapefileGeometries(shpBuffer, option.proj4);
    const point = geometries[0];
    expect(point?.type).toBe("Point");
    if (point?.type !== "Point") throw new Error("Expected Point geometry");
    expect(point.coordinates[0]).toBeCloseTo(expected[0], 5);
    expect(point.coordinates[1]).toBeCloseTo(expected[1], 5);
  });
});
