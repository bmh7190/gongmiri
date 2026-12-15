import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { parseArchive } from "./parse-archive";
import { createGeoJson, prepareExportCollection } from "./export-data";
import { getSridOption } from "./srid";
import { singleFieldDbf } from "./test-fixtures";

// Esri Shapefile Technical Description, tables 12 and 13. Offsets include the shape type.
function zRecord(heights: number[], withMeasure: boolean) {
  const count = heights.length;
  const zStart = 40 + 16 * count;
  const block = 16 + count * 8;
  const view = new DataView(new ArrayBuffer(zStart + block * (withMeasure ? 2 : 1)));
  view.setInt32(0, 18, true);
  const bounds = [200000, 600000, 200000 + (count - 1) * 100, 600000];
  bounds.forEach((value, i) => view.setFloat64(4 + i * 8, value, true));
  view.setInt32(36, count, true);
  heights.forEach((_, i) => {
    view.setFloat64(40 + 16 * i, 200000 + i * 100, true);
    view.setFloat64(48 + 16 * i, 600000, true);
  });
  [Math.min(...heights), Math.max(...heights), ...heights].forEach((value, i) => {
    view.setFloat64(zStart + i * 8, value, true);
    if (withMeasure) view.setFloat64(zStart + block + i * 8, 3, true);
  });
  return view.buffer;
}

async function archive(type: number, records: ArrayBuffer[]) {
  const shp = new DataView(new ArrayBuffer(100 + records.reduce((sum, row) => sum + 8 + row.byteLength, 0)));
  const shx = new DataView(new ArrayBuffer(100 + 8 * records.length));
  for (const file of [shp, shx]) {
    file.setInt32(0, 9994);
    file.setInt32(24, file.byteLength / 2);
    file.setInt32(28, 1000, true);
    file.setInt32(32, type, true);
  }
  let offset = 100;
  records.forEach((row, i) => {
    shx.setInt32(100 + 8 * i, offset / 2);
    shx.setInt32(104 + 8 * i, row.byteLength / 2);
    shp.setInt32(offset, i + 1);
    shp.setInt32(offset + 4, row.byteLength / 2);
    new Uint8Array(shp.buffer, offset + 8).set(new Uint8Array(row));
    offset += 8 + row.byteLength;
  });
  const zip = new JSZip();
  zip.file("survey.shp", shp.buffer);
  zip.file("survey.shx", shx.buffer);
  zip.file("survey.dbf", singleFieldDbf("N", 4, records.map((_, i) => String(i + 1))));
  zip.file("survey.prj", getSridOption(5186)!.proj4);
  const buffer = Uint8Array.from(await zip.generateAsync({ type: "uint8array" })).buffer;
  return { buffer, fileName: "survey.zip", fileBytes: buffer.byteLength, encoding: "auto", srid: null, allowAutoQuick: false } as const;
}

describe("MultiPointZ", () => {
  it.each(["quick", "full"] as const)("preserves heights and row positions with optional M data in %s", async mode => {
    const input = await archive(18, [
      zRecord([42.25], false), new ArrayBuffer(4), zRecord([-7.5], true),
      zRecord([42.25, 55.5], true), zRecord([0, 10], false),
    ]);
    const { collection } = await parseArchive({ ...input, mode });
    for (const projection of [null, getSridOption(5186)!.proj4]) {
      const json = createGeoJson(prepareExportCollection(collection, ["VALUE"], projection));
      const { features } = JSON.parse(json);
      const [x, y] = projection ? [200000, 600000] : [127, 38];
      expect(features[0].geometry.coordinates).toEqual([expect.closeTo(x, 6), expect.closeTo(y, 6), 42.25]);
      expect(features[1]).toMatchObject({ geometry: null, properties: { VALUE: 2 } });
      expect(features[2].geometry.coordinates[2]).toBe(-7.5);
      expect(features[2].geometry.bbox[2]).toBe(-7.5);
      expect(features[3].geometry.bbox[5]).toBe(55.5);
      expect(features[3].geometry.coordinates.map((p: number[]) => p[2])).toEqual([42.25, 55.5]);
      expect(features[4].geometry.coordinates.map((p: number[]) => p[2])).toEqual([0, 10]);
    }
  });

  it("rejects an incomplete Z array without reading the next row", async () => {
    const input = await archive(18, [zRecord([42], false).slice(0, 76), zRecord([1], true)]);
    await expect(parseArchive({ ...input, mode: "full" })).rejects.toThrow();
  });

  it("continues to parse regular PointZ records", async () => {
    const record = new DataView(new ArrayBuffer(36));
    record.setInt32(0, 11, true);
    [200000, 600000, 42.25, 3].forEach((value, i) => record.setFloat64(4 + i * 8, value, true));
    const input = await archive(11, [record.buffer]);
    const { collection } = await parseArchive({ ...input, mode: "full" });
    expect(collection.features[0].geometry).toMatchObject({
      type: "Point", coordinates: [expect.closeTo(127), expect.closeTo(38), 42.25],
    });
  });
});
