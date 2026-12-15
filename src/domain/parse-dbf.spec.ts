import { describe, expect, it } from "vitest";
import iconv from "iconv-lite";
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
