import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { createShapefileLayer, singleFieldDbf } from "./test-fixtures";
import { parseArchive } from "./parse-archive";
import { inspectZipEntries } from "./inspect-zip";
import { exportProjection, getSridOption } from "./srid";
import { createCsv, createGeoJson, prepareExportCollection } from "./export-data";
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
  it.each(["full", "quick"] as const)("%s에서 삭제된 DBF 행을 건너뛰고 도형과 ID를 유지한다", async mode => {
    const layer = await createShapefileLayer(points(3));
    layer.dbf = singleFieldDbf("N", 19, ["10", "9007199254740993", "30"]);
    new Uint8Array(layer.dbf)[65 + 20] = 0x2a;
    const data = await read(layer, mode);
    expect(data).toMatchObject({ totalFeatures: 2, displayedFeatures: 2, coordinateCount: 2 });
    expect(data.result.columns[0]).toMatchObject({ filled: 2, numericSummary: { mean: 20 } });
    const { features } = data.collection;
    expect(features[1].geometry).toMatchObject({ coordinates: [expect.closeTo(127.0002, 7), expect.closeTo(37)] });
    expect(createCsv(features, ["VALUE"])).toBe("\uFEFFfeature_id,VALUE\r\n1,10\r\n3,30");
    expect(JSON.parse(createGeoJson(data.collection)).features.map((f: { id: number }) => f.id)).toEqual([1, 3]);
  });

  it("Quick은 삭제 표시를 제외한 행으로 표본을 채운다", async () => {
    const layer = await createShapefileLayer(points(25_002));
    const view = new DataView(layer.dbf);
    view.setUint8(view.getUint16(8, true) + view.getUint16(10, true), 0x2a);
    const data = await read(layer, "quick");
    expect(data.totalFeatures).toBe(25_001);
    expect(data.displayedFeatures).toBe(25_000);
    expect(data.collection.features[1]).toMatchObject({ id: 3, properties: { seq: 2 } });
    expect(data.collection.features.at(-1)).toMatchObject({ id: 25_001, properties: { seq: 25_000 } });
  });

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
    expect(exportProjection(inspection, null)).toMatchObject({ kind: "available", projection: expect.any(String) });
  });

  it.each(["LineString", "Polygon"] as const)("원본 좌표 내보내기에서 %s의 경계를 실제 좌표로 계산한다", async type => {
    const start = [200000, 600000];
    const end = [201000, 601000];
    const layer = await createShapefileLayer({
      type: "FeatureCollection",
      features: [{
        type: "Feature", properties: { seq: 1 },
        geometry: type === "LineString"
          ? { type, coordinates: [start, end] }
          : { type, coordinates: [[start, [200000, 601000], end, [201000, 600000], start]] },
      }],
    });
    const projection = getSridOption(5186)!.proj4;
    const { collection } = await read(layer, "full", projection);
    const before = structuredClone(collection);
    const exported = prepareExportCollection(collection, ["seq"], projection);
    const geometry = JSON.parse(createGeoJson(exported)).features[0].geometry;
    expect(geometry.bbox.map(Math.round)).toEqual([200000, 600000, 201000, 601000]);
    const positions = type === "LineString" ? geometry.coordinates : geometry.coordinates[0];
    const [west, south, east, north] = geometry.bbox;
    for (const [x, y] of positions) {
      expect(x >= west && x <= east && y >= south && y <= north).toBe(true);
    }
    expect(prepareExportCollection(collection, ["seq"], null)).toEqual(before);
    expect(collection).toEqual(before);
  });

  it.each(["LineString", "Polygon"] as const)("EPSG:5186 %s의 WGS84 경계가 모든 꼭짓점을 포함한다", async type => {
    const a = [250000, 600000];
    const b = [260000, 600000];
    const layer = await createShapefileLayer({
      type: "FeatureCollection",
      features: [{
        type: "Feature", properties: { seq: 1 },
        geometry: type === "LineString"
          ? { type, coordinates: [a, b] }
          : { type, coordinates: [[a, b, [260000, 590000], [250000, 590000], a]] },
      }],
    });
    const projection = getSridOption(5186)!.proj4;
    for (const mode of ["quick", "full"] as const) {
      const { collection } = await read(layer, mode, projection);
      const before = structuredClone(collection);
      for (const target of [null, projection]) {
        const output = prepareExportCollection(collection, ["seq"], target);
        const geometry = JSON.parse(createGeoJson(output)).features[0].geometry;
        const points: number[][] = type === "LineString" ? geometry.coordinates : geometry.coordinates[0];
        const xs = points.map(p => p[0]);
        const ys = points.map(p => p[1]);
        expect(geometry.bbox).toEqual([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
        expect(points[0][0]).toBeCloseTo(target ? 250000 : 127.56925268, 6);
      }
      expect(collection).toEqual(before);
    }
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

  it("DBF에서 같은 이름으로 잘린 두 열을 표와 CSV, GeoJSON에 보존한다", async () => {
    const data = points(1);
    data.features[0].properties = { PARCEL_KEY_A: 101, PARCEL_KEY_B: 202 };
    const { collection, result } = await read(await createShapefileLayer(data));
    const fields = result.columns.map(column => column.name);
    expect(fields).toEqual(["PARCEL_KEY", "PARCEL_KEY_2"]);
    expect(createCsv(collection.features, fields)).toBe("\uFEFFfeature_id,PARCEL_KEY,PARCEL_KEY_2\r\n1,101,202");
    const json = createGeoJson(prepareExportCollection(collection, fields, null));
    expect(JSON.parse(json).features[0].properties).toEqual({ PARCEL_KEY: 101, PARCEL_KEY_2: 202 });
  });

  it("Quick과 Full 모두 원본 열 이름을 우선하고 중복 열에 사용하지 않은 번호를 붙인다", async () => {
    const data = points(25_001);
    data.features.forEach((feature, i) => {
      feature.properties = { ID: 101, ALT: 202, ID_2: 303, EXTRA: i };
    });
    const layer = await createShapefileLayer(data);
    // Give ALT and EXTRA the first field's name without changing their values.
    const bytes = new Uint8Array(layer.dbf);
    bytes.copyWithin(64, 32, 43);
    bytes.copyWithin(128, 32, 43);
    for (const mode of ["full", "quick"] as const) {
      const { collection, result } = await read(layer, mode);
      const fields = result.columns.map(column => column.name);
      expect(fields).toEqual(["ID", "ID_3", "ID_2", "ID_4"]);
      const row = collection.features[12345];
      expect(row.properties).toEqual({ ID: 101, ID_3: 202, ID_2: 303, ID_4: Number(row.id) - 1 });
      expect(createCsv([row], fields).split("\r\n")[1]).toBe(`${row.id},101,202,303,${Number(row.id) - 1}`);
      const json = createGeoJson(prepareExportCollection({ ...collection, features: [row] }, fields, null));
      expect(JSON.parse(json).features[0].properties).toEqual(row.properties);
    }
  });

  it.each([
    ["0000000000000000042", "1111010100100010002", 0],
    ["0000000000000042.25", "123456789012345.01", 2],
  ] as const)("Quick 표본 밖의 고정밀 수치도 열 전체의 원문 보존에 반영한다 (%s)", async (first, last, decimals) => {
    const count = 25_001;
    const layer = await createShapefileLayer(points(count));
    const values = Array<string>(count).fill("42");
    values[0] = first;
    values[1] = "";
    values[count - 1] = last;
    layer.dbf = singleFieldDbf("N", 19, values);
    new Uint8Array(layer.dbf)[49] = decimals;

    const full = await read(layer);
    const quick = await read(layer, "quick");
    expect(quick.collection.features.at(-1)?.id).toBe(count - 1);
    expect(quick.result.columns[0].dataType).toBe("string");
    for (const { collection } of [full, quick]) {
      const rows = collection.features.slice(0, 2);
      expect(rows.map(row => row.properties?.VALUE)).toEqual([values[0], null]);
      expect(createCsv(rows, ["VALUE"]).split("\r\n").slice(1)).toEqual(["1," + values[0], "2,"]);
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
