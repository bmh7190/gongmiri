import { parseEncodingLabel } from "./inspect-zip";
import type { EncodingOption, TextEncoding } from "./types";

export function resolveDbfEncoding(cpg: string | undefined, choice: EncodingOption): TextEncoding {
  if (choice !== "auto") return choice;
  return parseEncodingLabel(cpg ?? "") ?? "utf-8";
}

export function readDbfHeader(buffer: ArrayBuffer) {
  if (buffer.byteLength < 33) throw new Error("invalidDbfHeader");
  const view = new DataView(buffer);
  const records = view.getUint32(4, true);
  const headerBytes = view.getUint16(8, true);
  const recordBytes = view.getUint16(10, true);
  if (headerBytes < 33 || recordBytes < 1 || headerBytes + records * recordBytes > buffer.byteLength) {
    throw new Error("invalidDbfHeader");
  }
  return { records, headerBytes, recordBytes };
}

function calendarDate(text: string) {
  if (!/^\d{8}$/.test(text) || text === "00000000") return null;
  const date = [text.slice(0, 4), text.slice(4, 6), text.slice(6)].join("-");
  const time = Date.parse(date);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(date) ? date : null;
}

function decodeValue(type: string, text: string) {
  switch (type) {
    case "N":
    case "F":
    case "O": {
      if (!text) return null;
      const value = Number(text);
      if (!Number.isFinite(value)) return null;
      if (!Number.isSafeInteger(value) && /^[+-]?\d+$/.test(text)) return text;
      return value;
    }
    case "D": return calendarDate(text);
    case "L": return /^[yt]$/i.test(text) ? true : /^[nf]$/i.test(text) ? false : null;
    default: return text;
  }
}

export function parseDbfProperties(
  buffer: ArrayBuffer,
  cpg: string | undefined,
  choice: EncodingOption,
): Record<string, unknown>[] {
  const { records, headerBytes, recordBytes } = readDbfHeader(buffer);
  const encoding = resolveDbfEncoding(cpg, choice);
  const decoder = new TextDecoder(encoding === "utf-8" ? "utf-8" : "euc-kr");
  const bytes = new Uint8Array(buffer);
  const read = (start: number, length: number) =>
    decoder.decode(bytes.subarray(start, start + length)).replaceAll("\0", "").trim();

  // Keep physical row positions aligned with SHP records, including null shapes.
  const rows: Record<string, unknown>[] = Array.from({ length: records }, () => Object.create(null));
  let offset = 1; // Each record starts with the deletion flag.
  for (let field = 32; field < headerBytes; field += 32) {
    if (bytes[field] === 0x0d) return rows;
    if (field + 32 >= headerBytes) throw new Error("invalidDbfField");
    const name = read(field, 11);
    const type = String.fromCharCode(bytes[field + 11]);
    const width = bytes[field + 16];
    if (!width || offset + width > recordBytes) throw new Error("invalidDbfField");

    const raw = (row: number) => read(headerBytes + row * recordBytes + offset, width);
    const numeric = type === "N" || type === "F" || type === "O";
    let preserveText = false;
    for (let i = 0; i < records; i++) {
      const value = decodeValue(type, raw(i));
      if (numeric && typeof value === "string") {
        preserveText = true;
        break;
      }
      rows[i][name] = value;
    }
    // One unsafe integer makes this an identifier column. Re-read earlier rows
    // from the original bytes so even leading zeros survive the conversion.
    if (preserveText) {
      for (let i = 0; i < records; i++) rows[i][name] = raw(i) || null;
    }
    offset += width;
  }
  throw new Error("invalidDbfHeader");
}
