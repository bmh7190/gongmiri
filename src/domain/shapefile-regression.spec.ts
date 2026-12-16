// 실제 파일 대신 메모리에서 생성한 작은 ZIP을 사용한다.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { iter } from "but-unzip";
import JSZip from "jszip";
import shpwrite from "@mapbox/shp-write";
import { prepareExportCollection } from "./export-data";
import { inspectZipEntries } from "./inspect-zip";
import type { ParseRequest, ParserWorkerMessage } from "./parser-protocol";
import { detectSridFromPrj, exportProjection, getSridOption } from "./srid";
import type { FeatureCollectionGeometry, ParseMode, SridCode } from "./types";
import { buildNumericStops } from "./visualization";

type Layer = Record<string, Uint8Array>;
type PointXY = [number, number];

function pointCollection(xy: PointXY, properties: Record<string, unknown>): FeatureCollectionGeometry {
  return {
    type: "FeatureCollection",
    features: [{ type: "Feature", geometry: { type: "Point", coordinates: xy }, properties }],
  };
}

async function makeLayer(xy: PointXY, id: string): Promise<Layer> {
  const bytes = await shpwrite.zip(pointCollection(xy, { OBJECTID: 7, id }), {
    outputType: "uint8array",
  });
  const layer: Layer = {};
  for (const entry of iter(bytes)) {
    const suffix = entry.filename.split(".").at(-1)!.toLowerCase();
    layer[suffix] = Uint8Array.from(await entry.read());
  }
  return layer;
}

async function archive(layers: Record<string, Layer>): Promise<ArrayBuffer> {
  const zip = new JSZip();
  for (const [path, entries] of Object.entries(layers)) {
    for (const [ext, bytes] of Object.entries(entries)) {
      zip.file(path + "." + ext, bytes);
    }
  }
  return Uint8Array.from(await zip.generateAsync({ type: "uint8array" })).buffer;
}

function makeNullShape(layer: Layer): Layer {
  // 첫 레코드를 도형 유형 0으로 바꾸고 SHP 및 SHX의 길이를 16비트 워드 단위로 맞춘다.
  const shp = layer.shp.slice(0, 112);
  const shx = layer.shx.slice();
  const view = new DataView(shp.buffer);
  view.setInt32(24, 56, false);
  view.setInt32(104, 2, false);
  view.setInt32(108, 0, true);
  new DataView(shx.buffer).setInt32(104, 2, false);
  return { ...layer, shp, shx };
}

// 브라우저 Worker의 입출력만 대체하고 실제 파싱 핸들러를 실행한다.
type Listener = (event: Pick<MessageEvent<ParseRequest>, "data">) => Promise<void>;
let onParse: Listener;
const responses: ParserWorkerMessage[] = [];
let first: Layer;
let second: Layer;

beforeAll(async () => {
  first = await makeLayer([127, 38], "A");
  second = await makeLayer([128, 37], "B");
  vi.stubGlobal("self", {
    addEventListener(type: string, handler: Listener) {
      if (type === "message") onParse = handler;
    },
  });
  vi.stubGlobal("postMessage", (message: ParserWorkerMessage) => responses.push(message));
  await import("../workers/parser");
});

afterAll(() => vi.unstubAllGlobals());

async function parse(layers: Record<string, Layer>, srid: SridCode | null = null, mode: ParseMode = "full") {
  const buffer = await archive(layers);
  responses.length = 0;
  await onParse({
    data: {
      id: 1, buffer, fileName: "review.zip", fileBytes: buffer.byteLength,
      encoding: "auto", srid, mode, allowAutoQuick: false,
    },
  });
  const message = responses.at(-1);
  if (message?.status !== "success") {
    throw new Error(message?.status === "error" ? message.code : "결과 메시지 누락");
  }
  return message.dataset.collection;
}

describe("좌표계 기준점", () => {
  // EPSG.io의 각 코드에 명시된 투영 원점. 입력 순서는 easting, northing이다.
  // 읽기와 내보내기를 서로 독립된 기대값으로 검증한다.
  it.each<[SridCode, PointXY, PointXY]>([
    [5179, [1_000_000, 2_000_000], [127.5, 38]],
    [5186, [200_000, 600_000], [127, 38]],
    [5181, [200_000, 500_000], [127, 38]],
    [5183, [200_000, 500_000], [129, 38]],
    [4326, [127, 38], [127, 38]],
    // Independent PROJ reference points, always_xy=True (EPSG:5191 for Korean 1985).
    [2098, [222540.35635, 344347.88277], [125.25, 36.6]],
    [5174, [199929.39163, 388707.24304], [127, 37]],
    [5175, [153462.06533, 50508.91403], [126.5, 33.5]],
    [5176, [199943.57297, 277736.73876], [129, 36]],
  ])("EPSG %i 수동 지정과 원본 좌표 내보내기", async (code, xy, lonLat) => {
    const layer = await makeLayer(xy, "ref");
    const parsed = await parse({ ref: { shp: layer.shp, shx: layer.shx, dbf: layer.dbf } }, code);
    const geometry = parsed.features[0].geometry;
    if (geometry?.type !== "Point") throw new Error("점 도형 누락");
    expect.soft(geometry.coordinates[0]).toBeCloseTo(lonLat[0], 5);
    expect.soft(geometry.coordinates[1]).toBeCloseTo(lonLat[1], 5);

    const source = pointCollection(lonLat, {});
    const output = prepareExportCollection(source, [], getSridOption(code)!.proj4);
    const projected = output.features[0].geometry;
    if (projected?.type !== "Point") throw new Error("내보낸 점 도형 누락");
    expect.soft(projected.coordinates[0]).toBeCloseTo(xy[0], 1);
    expect.soft(projected.coordinates[1]).toBeCloseTo(xy[1], 1);
  });

  it("중첩된 지리 좌표계보다 바깥 투영 좌표계 코드를 우선한다", () => {
    const wkt = 'PROJCS["WGS 84 / Pseudo-Mercator",GEOGCS["WGS 84",AUTHORITY["EPSG","4326"]],AUTHORITY["EPSG","3857"]]';
    expect(detectSridFromPrj(wkt)).toBe(3857);
  });
});

describe("여러 레이어와 속성 보존", () => {
  it("macOS 부가 파일이 있어도 실제 레이어의 좌표계와 파싱 결과를 유지한다", async () => {
    const clean = { "중첩/roads": first };
    const appleDouble = Uint8Array.of(0x00, 0x05, 0x16, 0x07, 0, 2, 0, 0);
    const metadata = { shp: appleDouble, shx: appleDouble, dbf: appleDouble, prj: appleDouble };
    const layers = {
      "__MACOSX/중첩/._roads": metadata,
      "backup\\__MACOSX\\._other": metadata,
      "중첩/._roads": metadata,
      ...clean,
    };
    expect.soft(await inspectZipEntries(await archive(layers))).toEqual(await inspectZipEntries(await archive(clean)));
    for (const mode of ["full", "quick"] as const) {
      expect(await parse(layers, null, mode)).toEqual(await parse(clean, null, mode));
    }
  });

  it("부가 파일과 비슷한 이름의 실제 레이어를 유지하고 손상된 SHX도 검사한다", async () => {
    const layers = { "__MACOSX_data/._real": first, "data/road._backup": second };
    expect((await parse(layers)).features).toHaveLength(2);
    const broken = { ...first, shx: first.shx.slice(0, 12) };
    await expect(parse({ "data/._real": broken })).rejects.toThrow("invalidIndex");
  });

  it("서로 다른 디렉터리의 동명 레이어를 모두 보존한다", async () => {
    const layers = { "a/roads": first, "b/roads": second };
    const inspection = await inspectZipEntries(await archive(layers));
    expect.soft(inspection.layers).toHaveLength(2);
    expect((await parse(layers)).features).toHaveLength(2);
  });

  it("다른 디렉터리의 DBF로 누락 파일을 채우지 않는다", async () => {
    const buffer = await archive({
      "a/roads": { shp: first.shp, shx: first.shx, prj: first.prj },
      "b/roads": { dbf: second.dbf },
    });
    expect((await inspectZipEntries(buffer)).hasValidLayer).toBe(false);
  });

  it("모든 레이어에 PRJ가 있어도 서로 다르면 단일 원본 좌표계로 저장하지 않는다", async () => {
    const other = { ...second, prj: new TextEncoder().encode(getSridOption(5186)!.proj4) };
    const inspection = await inspectZipEntries(await archive({ one: first, two: other }));
    expect(inspection.allProjectionsResolved).toBe(true);
    expect(exportProjection(inspection, null)).toEqual({ kind: "mixed", projection: null });
    expect(exportProjection(inspection, 5186)).toEqual({
      kind: "available", code: 5186, projection: getSridOption(5186)!.proj4,
    });
  });

  it("DBF 행 수가 SHX 레코드 수와 다르면 병합을 거부한다", async () => {
    const dbf = first.dbf.slice();
    new DataView(dbf.buffer).setUint32(4, 2, true);
    await expect(parse({ broken: { ...first, dbf } })).rejects.toThrow("parseFailed");
  });

  it("불완전한 레이어와 무관한 PRJ는 건너뛴다", async () => {
    const layers = { complete: first, orphan: { shp: second.shp, prj: new TextEncoder().encode("bad") } };
    expect((await inspectZipEntries(await archive(layers))).detectedSridCode).toBe(4326);
    expect((await parse(layers)).features).toHaveLength(1);
  });

  it("PRJ가 누락된 레이어에만 수동 좌표계를 사용하고 혼합 원본 저장은 막는다", async () => {
    const projected = await makeLayer([200000, 600000], "C");
    const { shp, shx, dbf } = projected;
    const layers = { geo: first, projected: { shp, shx, dbf } };
    const inspection = await inspectZipEntries(await archive(layers));
    expect(inspection.layers.find(layer => layer.name === "projected")?.hasPrjFile).toBe(false);
    expect(inspection.unresolvedLayers).toEqual(["projected"]);
    expect(inspection.allProjectionsResolved).toBe(false);
    expect(exportProjection(inspection, 5186)).toEqual({ kind: "mixed", projection: null });
    for (const { geometry } of (await parse(layers, 5186)).features) {
      if (geometry?.type !== "Point") throw new Error("점 도형 누락");
      expect(geometry.coordinates[0]).toBeCloseTo(127);
      expect(geometry.coordinates[1]).toBeCloseTo(38);
    }
  });

  it("해석할 수 없는 PRJ만 수동 선택 대상으로 표시하고 정상 레이어의 좌표계를 유지한다", async () => {
    const invalid = await makeLayer([200000, 600000], "bad");
    invalid.prj = new TextEncoder().encode("broken projection");
    const layers = { valid: first, "sub/invalid": invalid };
    const inspection = await inspectZipEntries(await archive(layers));
    expect(inspection.layers.every(layer => layer.hasPrjFile)).toBe(true);
    expect(inspection).toMatchObject({
      allProjectionsResolved: false, unresolvedLayers: ["sub/invalid"], mixedProjections: true,
    });
    const result = await parse(layers, 5186);
    for (const { geometry } of result.features) {
      if (geometry?.type !== "Point") throw new Error("점 도형 누락");
      expect(geometry.coordinates[0]).toBeCloseTo(127);
      expect(geometry.coordinates[1]).toBeCloseTo(38);
    }
  });

  it("지원 범위 밖의 투영 좌표계를 내부 WGS84로 오인하지 않는다", () => {
    expect(detectSridFromPrj('PROJCS["WGS 84 / UTM zone 52N",GEOGCS["WGS 84",AUTHORITY["EPSG","4326"]]]')).toBeUndefined();
    expect(detectSridFromPrj('PROJCRS["custom",BASEGEOGCRS["A",ID["EPSG",4326]],ID["EPSG",5186]]')).toBe(5186);
  });

  it("OBJECTID가 겹쳐도 선택 키는 유일하고 내보낸 id는 원본과 같다", async () => {
    const dataset = await parse({ roads: first, buildings: second });
    const exported = prepareExportCollection(dataset, ["id"], null);
    expect.soft(new Set(dataset.features.map((f) => f.id)).size).toBe(2);
    expect(exported.features.map((f) => f.properties?.id).sort()).toEqual(["A", "B"]);
  });
});

describe("도형이 없는 행과 중복 통계값", () => {
  it.each(["full", "quick"] as const)("%s에서 전체 삭제 레이어 뒤의 Null Shape과 원본 ID를 유지한다", async mode => {
    const deleted = await makeLayer([127, 38], "deleted");
    deleted.dbf[new DataView(deleted.dbf.buffer).getUint16(8, true)] = 0x2a;
    expect((await parse({ deleted }, null, mode)).features).toEqual([]);
    const data = await parse({ deleted, empty: makeNullShape(first), active: second }, null, mode);
    expect(data.features).toMatchObject([
      { id: 2, geometry: null, properties: { OBJECTID: 7 } },
      { id: 3, geometry: { type: "Point" }, properties: { OBJECTID: 7 } },
    ]);
  });

  it("Quick에서도 Null Shape의 속성을 유지한다", async () => {
    const data = await parse({ rows: makeNullShape(first) }, null, "quick");
    expect(data.features[0]).toMatchObject({ geometry: null, properties: { OBJECTID: 7 } });
  });

  it("원본 좌표계로 내보낼 때 Null Shape을 유지한다", async () => {
    const data = await parse({ rows: makeNullShape(first) });
    const output = prepareExportCollection(data, ["OBJECTID"], getSridOption(5186)!.proj4);
    expect(output.features[0]).toMatchObject({ geometry: null, properties: { OBJECTID: 7 } });
  });

  it("분위수 경곗값이 겹치는 경우 색상 보간에 중복값을 넘기지 않는다", () => {
    const features = [0, 0, 0, 0, 10].map((v) => pointCollection([127, 38], { v }).features[0]);
    const { stops } = buildNumericStops({ type: "FeatureCollection", features }, "v", "quantile");
    const values = stops.map((stop) => stop.value);
    expect(values[0]).toBe(0);
    expect(values.at(-1)).toBe(10);
    expect(values.every((v, i) => i === 0 || v > values[i - 1])).toBe(true);
  });
});
