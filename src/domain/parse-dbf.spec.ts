import { describe, expect, it } from "vitest";
import iconv from "iconv-lite";
import { createCsv, createGeoJson } from "./export-data";
import { summarizeCollection } from "./summarize-collection";
import { collection, singleFieldDbf } from "./test-fixtures";
import { parseEncodingLabel } from "./inspect-zip";
import { parseDbfProperties } from "./parse-dbf";

const createCharacterDbf = (
  value: string,
  encoding: "utf-8" | "cp949" | "euc-kr",
): ArrayBuffer => {
  const encoded = iconv.encode(value, encoding);
  const fieldLength = Math.max(32, encoded.length);
  const headerLength = 65;
  const recordLength = fieldLength + 1;
  const bytes = new Uint8Array(headerLength + recordLength + 1);
  const view = new DataView(bytes.buffer);

  bytes[0] = 0x03;
  bytes[1] = 126;
  bytes[2] = 8;
  bytes[3] = 31;
  view.setUint32(4, 1, true);
  view.setUint16(8, headerLength, true);
  view.setUint16(10, recordLength, true);
  bytes.set(new TextEncoder().encode("NAME"), 32);
  bytes[43] = "C".charCodeAt(0);
  bytes[48] = fieldLength;
  bytes[64] = 0x0d;
  bytes[65] = 0x20;
  bytes.fill(0x20, 66, 66 + fieldLength);
  bytes.set(encoded, 66);
  bytes[bytes.length - 1] = 0x1a;
  return bytes.buffer;
};

describe("encoding labels", () => {
  it.each([
    ["UTF-8", "utf-8"],
    ["MS949", "cp949"],
    ["EUC-KR", "euc-kr"],
  ])("maps %s to %s", (label, expected) => {
    expect(parseEncodingLabel(label)).toBe(expected);
  });

  it.each([
    ["UTF-8", "utf-8", "서울 데이터"],
    ["MS949", "cp949", "서울 데이터"],
    ["EUC-KR", "euc-kr", "서울 지도"],
  ] as const)("decodes an actual %s DBF record", (cpg, encoding, expected) => {
    const dbf = createCharacterDbf(expected, encoding);
    expect(parseDbfProperties(dbf, cpg, "auto"))
      .toEqual([{ NAME: expected }]);
  });

  it("respects manual CP949 with missing or incorrect CPG", () => {
    const expected = "한글 속성";
    const dbf = createCharacterDbf(expected, "cp949");
    expect(parseDbfProperties(dbf, "UTF-8", "cp949")).toEqual([{ NAME: expected }]);
    expect(parseDbfProperties(dbf, undefined, "cp949"))
      .toEqual([{ NAME: expected }]);
  });
});

describe("DBF field values", () => {
  function parse(type: "N" | "D", width: number, values: string[]) {
    const data = collection(values.length);
    const rows = parseDbfProperties(singleFieldDbf(type, width, values), undefined, "auto");
    rows.forEach((row, i) => { data.features[i].properties = row; });
    return data;
  }

  it("keeps large IDs distinct and preserves original digits throughout the column", () => {
    const ids = ["00042", "1111010100100010001", "1111010100100010002"];
    const data = parse("N", 19, [...ids, ""]);
    expect(data.features.map(f => f.properties?.VALUE)).toEqual([...ids, null]);
    expect(createCsv(data.features, ["VALUE"]).split("\r\n").slice(1))
      .toEqual(["0,00042", "1," + ids[1], "2," + ids[2], "3,"]);
    expect(JSON.parse(createGeoJson(data)).features[2].properties.VALUE).toBe(ids[2]);
    expect(summarizeCollection(data, "test").columns[0]).toMatchObject({ uniqueCount: 3, dataType: "string" });
  });

  it("uses active rows outside the sample at the 16-digit precision boundary", () => {
    const dbf = singleFieldDbf("N", 16, ["00042", "9007199254740992", ""]);
    const sample = () => parseDbfProperties(dbf, undefined, "auto", [0, 2]).map(row => row.VALUE);
    expect(sample()).toEqual(["00042", null]);

    const header = new DataView(dbf);
    const secondRow = header.getUint16(8, true) + header.getUint16(10, true);
    header.setUint8(secondRow, 0x2a);
    expect(sample()).toEqual([42, null]);
  });

  it("checks signed integers across the source without changing safe numeric samples", () => {
    const sample = (last: string) => parseDbfProperties(
      singleFieldDbf("N", 19, ["00042", "-7.5", last]), undefined, "auto", [1, 0],
    ).map(row => row.VALUE);
    expect(sample("-9007199254740992")).toEqual(["-7.5", "00042"]);
    expect(sample("9007199254740991")).toEqual([-7.5, 42]);
  });

  it.each([
    ["123456789012345.01", "123456789012345.02"],
    ["9007199254740992.00", "9007199254740993.00"],
    ["-123456789012345.01", "-123456789012345.02"],
  ])("keeps distinct fixed-point values %s and %s through export", (first, second) => {
    const data = parse("N", 19, [first, second, "42.25", ""]);
    expect(summarizeCollection(data, "test").columns[0]).toMatchObject({ uniqueCount: 3, empty: 1 });
    expect(createCsv(data.features, ["VALUE"]).split("\r\n").slice(1))
      .toEqual(["0," + first, "1," + second, "2,42.25", "3,"]);
    const output = JSON.parse(createGeoJson(data));
    expect(output.features[0].properties.VALUE).toBe(first);
    expect(output.features[1].properties.VALUE).toBe(second);
    expect(output.features[3].properties.VALUE).toBeNull();
  });

  it("keeps safe decimals numeric regardless of padding and exponent formatting", () => {
    const data = parse("N", 19, ["+000000000042.2500", "-0.00000001000000", "0.10", "9007199254740991.00", ""]);
    expect(data.features.map(f => f.properties?.VALUE)).toEqual([42.25, -1e-8, 0.1, Number.MAX_SAFE_INTEGER, null]);
    expect(summarizeCollection(data, "test").columns[0].dataType).toBe("number");
  });

  it("rejects sample indices outside the DBF", () => {
    const dbf = singleFieldDbf("N", 10, ["34"]);
    expect(() => parseDbfProperties(dbf, undefined, "auto", [1])).toThrow("invalidDbfRecord");
  });

  it("counts blanks as missing without disqualifying numeric columns", () => {
    const data = parse("N", 8, ["42", ""]);
    expect(summarizeCollection(data, "test").columns[0]).toMatchObject({
      dataType: "number", filled: 1, empty: 1, fillRate: 50, numericSummary: { mean: 42 },
    });
    expect(createCsv(data.features, ["VALUE"]).split("\r\n")[2]).toBe("1,");
  });

  it("retains ordinary negative, decimal and zero values", () => {
    const data = parse("N", 19, ["-1", "7.25", "0", "9007199254740991"]);
    expect(data.features.map(f => f.properties?.VALUE)).toEqual([-1, 7.25, 0, Number.MAX_SAFE_INTEGER]);
  });

  it("preserves calendar days without time zones or extra quotation marks", () => {
    const data = parse("D", 8, ["20261215", "", "20240229", "20230229", "00000000"]);
    expect(data.features.map(f => f.properties?.VALUE))
      .toEqual(["2026-12-15", null, "2024-02-29", null, null]);
    expect(createCsv(data.features, ["VALUE"]).split("\r\n")[1]).toBe("0,2026-12-15");
    expect(JSON.parse(createGeoJson(data)).features[0].properties.VALUE).toBe("2026-12-15");
  });

  it("rejects a truncated record", () => {
    const broken = singleFieldDbf("N", 8, ["1"]).slice(0, -2);
    expect(() => parseDbfProperties(broken, undefined, "auto")).toThrow("invalidDbfHeader");
  });
});
