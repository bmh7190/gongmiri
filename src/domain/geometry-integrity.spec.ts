import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { createShapefileLayer } from "./test-fixtures";
import { parseArchive } from "./parse-archive";
import { inspectZipEntries } from "./inspect-zip";
import { exportProjection } from "./srid";
import { createGeoJson, prepareExportCollection } from "./export-data";
import type { FeatureCollectionGeometry, ParseMode } from "./types";

type Layer = Awaited<ReturnType<typeof createShapefileLayer>>;
const wgs = "+proj=longlat +datum=WGS84 +no_defs";

function points(n: number, start = [127, 37]): FeatureCollectionGeometry {
  return {
    type: "FeatureCollection",
    features: Array.from({ length: n }, (_, i) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [start[0] + i / 10000, start[1]] },
      properties: { seq: i },
    })),
  };
}

async function read(layer: Layer, mode: ParseMode = "full", prj = wgs) {
  const zip = new JSZip();
  for (const [ext, bytes] of Object.entries(layer)) zip.file("test." + ext, bytes);
  zip.file("test.prj", prj);
  const buffer = Uint8Array.from(await zip.generateAsync({ type: "uint8array" })).buffer;
  return parseArchive({
    fileName: "test.zip", buffer, fileBytes: buffer.byteLength,
    encoding: "auto", mode, srid: null, allowAutoQuick: false,
  });
}

describe("좌표 및 속성 정합성", () => {
  it("정상 투영식은 경위도로 변환한다 (대조군)", async () => {
    const layer = await createShapefileLayer(points(1, [200000, 600000]));
    const result = await read(layer, "full",
      "+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=600000 +ellps=GRS80 +units=m");
    const geometry = result.collection.features[0].geometry;
    if (geometry?.type !== "Point") throw new Error("Expected a point");
    expect(geometry.coordinates[0]).toBeCloseTo(127, 8);
    expect(geometry.coordinates[1]).toBeCloseTo(38, 8);
  });

  it("해석할 수 없는 PRJ의 미터 좌표를 WGS84로 통과시키지 않는다", async () => {
    const layer = await createShapefileLayer(points(1, [200000, 600000]));
    await expect(read(layer, "full", "broken projection")).rejects.toMatchObject({
      code: "invalidCoordinates", layer: "test",
    });
  });

  it("동일한 투영식의 줄바꿈만 달라도 원본 좌표 저장이 가능해야 한다", async () => {
    const layer = await createShapefileLayer(points(1, [200000, 600000]));
    const prj = 'PROJCS["KGD2002 / Central Belt 2010",GEOGCS["KGD2002",DATUM["D_Korea_2000",SPHEROID["GRS 1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",38],PARAMETER["central_meridian",127],PARAMETER["scale_factor",1],PARAMETER["false_easting",200000],PARAMETER["false_northing",600000],UNIT["metre",1],AUTHORITY["EPSG","5186"]]';
    const zip = new JSZip();
    for (const [index, wkt] of [prj, prj.replace(",GEOGCS", ",\n GEOGCS")].entries()) {
      for (const [ext, bytes] of Object.entries(layer)) zip.file(index + "." + ext, bytes);
      zip.file(index + ".prj", wkt);
    }
    const buffer = Uint8Array.from(await zip.generateAsync({ type: "uint8array" })).buffer;
    const inspection = await inspectZipEntries(buffer);
    const result = await parseArchive({ fileName: "same.zip", buffer, fileBytes: buffer.byteLength,
      encoding: "auto", mode: "full", srid: null, allowAutoQuick: false });
    for (const feature of result.collection.features) {
      if (feature.geometry?.type !== "Point") throw new Error("Expected a point");
      expect(feature.geometry.coordinates[0]).toBeCloseTo(127, 6);
      expect(feature.geometry.coordinates[1]).toBeCloseTo(38, 6);
    }
    expect.soft(inspection.mixedProjections).toBe(false);
    expect(exportProjection(inspection, null)).not.toBeNull();
  });

  it("Quick GeoJSON 저장 시 짧은 선의 두 끝점을 유지한다", async () => {
    const layer = await createShapefileLayer({
      type: "FeatureCollection",
      features: [{ type: "Feature", properties: { seq: 1 }, geometry: {
        type: "LineString", coordinates: [[127.000001, 37], [127.000004, 37]],
      } }],
    });
    const exported = async (mode: ParseMode) => {
      const { collection } = await read(layer, mode);
      return JSON.parse(createGeoJson(prepareExportCollection(collection, ["seq"], null)))
        .features[0].geometry.coordinates;
    };
    const full = await exported("full");
    expect(full[0]).not.toEqual(full[1]);
    expect(await exported("quick")).toEqual(full);
  });

  it.each([25000, 25001])("Quick의 %i개 입력에서 같은 행의 좌표와 정밀도를 유지한다", async count => {
    const layer = await createShapefileLayer(points(count, [127.000001, 37]));
    const { collection: full } = await read(layer);
    const { collection: quick } = await read(layer, "quick");
    expect(quick.features).toHaveLength(25000);
    for (const feature of [quick.features[0], quick.features[12345], quick.features.at(-1)!]) {
      expect(feature).toEqual(full.features[Number(feature.id) - 1]);
    }
  });

  it.each(["offset", "length", "number"])("잘못된 SHX 또는 SHP 레코드를 거부한다 (%s)", async field => {
    const layer = await createShapefileLayer(points(3));
    const index = new DataView(layer.shx);
    if (field === "offset") index.setInt32(100, index.getInt32(108));
    if (field === "length") index.setInt32(104, 9);
    if (field === "number") new DataView(layer.shp).setInt32(100, 2);
    await expect(read(layer, "quick")).rejects.toMatchObject({ code: "invalidIndex", layer: "test" });
  });

  it("투영식 변환 결과가 경위도 범위를 벗어나면 저장하지 않는다", async () => {
    const layer = await createShapefileLayer(points(1, [200000, 600000]));
    await expect(read(layer)).rejects.toMatchObject({ code: "invalidCoordinates" });
  });
});
