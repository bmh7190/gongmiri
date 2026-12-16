import { parseEncodingLabel } from "./inspect-zip";
import type { EncodingOption, TextEncoding } from "./types";

export function resolveDbfEncoding(cpg: string | undefined, choice: EncodingOption): TextEncoding {
  if (choice !== "auto") return choice;
  return parseEncodingLabel(cpg ?? "") ?? "utf-8";
}

export function readDbfHeader(buffer: ArrayBuffer) {
  if (buffer.byteLength < 33) throw new Error("invalidDbfHeader");
  const view = new DataView(buffer);
  const physicalRecordCount = view.getUint32(4, true);
  const headerBytes = view.getUint16(8, true);
  const recordBytes = view.getUint16(10, true);
  if (headerBytes < 33 || recordBytes < 1 || headerBytes + physicalRecordCount * recordBytes > buffer.byteLength) {
    throw new Error("invalidDbfHeader");
  }
  return { physicalRecordCount, headerBytes, recordBytes };
}

export function indexDbf(buffer: ArrayBuffer) {
  const { physicalRecordCount, headerBytes, recordBytes } = readDbfHeader(buffer);
  const bytes = new Uint8Array(buffer);
  const isDeleted = (row: number) => bytes[headerBytes + row * recordBytes] === 0x2a;
  // Leave ordinary files on the contiguous path without allocating an index per row.
  let activeIndices: number[] | undefined;
  for (let row = 0; row < physicalRecordCount; row++) {
    if (isDeleted(row)) {
      activeIndices ??= Array.from({ length: row }, (_, i) => i);
    } else {
      activeIndices?.push(row);
    }
  }
  const activeRecordCount = activeIndices?.length ?? physicalRecordCount;
  return { bytes, physicalRecordCount, activeRecordCount, headerBytes, recordBytes, activeIndices, isDeleted };
}

function calendarDate(text: string) {
  if (!/^\d{8}$/.test(text) || text === "00000000") return null;
  const date = [text.slice(0, 4), text.slice(4, 6), text.slice(6)].join("-");
  const time = Date.parse(date);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(date) ? date : null;
}

type DbfIndex = ReturnType<typeof indexDbf>;
type DbfField = { name: string; type: string; offset: number; width: number };

const NUMERIC_PRECISION_CHECK_LENGTH = 16;
const isNumericField = (type: string) => type === "N" || type === "F" || type === "O";

// Compare decimal digits and their position without rounding the source through Number.
// Padding and exponent notation alone do not change the value (e.g. 0.00000010 and 1e-7).
function decimalKey(text: string) {
  const match = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(text);
  if (!match) return undefined;
  const [, sign, whole, fraction = "", exponent = "0"] = match;
  const digits = (whole + fraction).replace(/^0+/, "");
  if (!digits) return "0";
  const position = digits.length - fraction.length + Number(exponent);
  return (sign === "-" ? "-" : "") + digits.replace(/0+$/, "") + "e" + position;
}

function losesNumericPrecision(text: string): boolean {
  if (text.length < NUMERIC_PRECISION_CHECK_LENGTH) return false;
  const value = Number(text);
  if (!Number.isFinite(value)) return false;
  if (Number.isInteger(value) && !Number.isSafeInteger(value)) return true;
  const result = String(value);
  if (text === result) return false;
  const source = decimalKey(text);
  return source !== undefined && source !== decimalKey(result);
}

function shouldPreserveNumericText(
  field: DbfField,
  dbf: DbfIndex,
  readValue: (physicalRow: number) => string,
): boolean {
  if (!isNumericField(field.type) || field.width < NUMERIC_PRECISION_CHECK_LENGTH) return false;

  // One value anywhere in the active column determines the type, even outside the Quick sample.
  for (let row = 0; row < dbf.activeRecordCount; row++) {
    const physicalRow = dbf.activeIndices?.[row] ?? row;
    if (losesNumericPrecision(readValue(physicalRow))) return true;
  }
  return false;
}

function decodeValue(type: string, text: string) {
  if (isNumericField(type)) {
    if (!text) return null;
    const value = Number(text);
    return Number.isFinite(value) ? value : null;
  }
  switch (type) {
    case "D": return calendarDate(text);
    case "L": return /^[yt]$/i.test(text) ? true : /^[nf]$/i.test(text) ? false : null;
    default: return text;
  }
}

function readFields(
  bytes: Uint8Array,
  headerBytes: number,
  recordBytes: number,
  read: (start: number, length: number) => string,
) {
  const fields: DbfField[] = [];
  let offset = 1; // Each record starts with the deletion flag.
  for (let field = 32; field < headerBytes; field += 32) {
    if (bytes[field] === 0x0d) return fields;
    if (field + 32 >= headerBytes) throw new Error("invalidDbfField");
    const name = read(field, 11);
    const type = String.fromCharCode(bytes[field + 11]);
    const width = bytes[field + 16];
    if (!width || offset + width > recordBytes) throw new Error("invalidDbfField");
    fields.push({ name, type, width, offset });
    offset += width;
  }
  throw new Error("invalidDbfHeader");
}

// Reserve every original name first, even if it occurs after the duplicate.
function uniqueFieldNames(names: string[]) {
  const reserved = new Set(names);
  const nextSuffix = new Map<string, number>();
  return names.map(name => {
    let suffix = nextSuffix.get(name);
    if (suffix === undefined) {
      nextSuffix.set(name, 2);
      return name;
    }
    while (reserved.has(`${name}_${suffix}`)) suffix++;
    nextSuffix.set(name, suffix + 1);
    return `${name}_${suffix}`;
  });
}

export function parseDbfProperties(
  source: ArrayBuffer | DbfIndex,
  cpg: string | undefined,
  choice: EncodingOption,
  selectedIndices?: readonly number[],
): Record<string, unknown>[] {
  const dbf = source instanceof ArrayBuffer ? indexDbf(source) : source;
  const { bytes, headerBytes, recordBytes } = dbf;
  if (selectedIndices?.some(row =>
    !Number.isInteger(row) || row < 0 || row >= dbf.physicalRecordCount || dbf.isDeleted(row)
  )) {
    throw new Error("invalidDbfRecord");
  }
  const encoding = resolveDbfEncoding(cpg, choice);
  const decoder = new TextDecoder(encoding === "utf-8" ? "utf-8" : "euc-kr");
  const read = (start: number, length: number) =>
    decoder.decode(bytes.subarray(start, start + length)).replaceAll("\0", "").trim();

  const fields = readFields(bytes, headerBytes, recordBytes, read);
  const names = uniqueFieldNames(fields.map(field => field.name));
  // Keep physical row positions aligned with SHP records, including null shapes.
  const indices = selectedIndices ?? dbf.activeIndices;
  const length = selectedIndices?.length ?? dbf.activeRecordCount;
  const rows: Record<string, unknown>[] = Array.from({ length }, () => Object.create(null));
  for (const [index, field] of fields.entries()) {
    const name = names[index];
    const readValue = (row: number) => read(headerBytes + row * recordBytes + field.offset, field.width);
    const preserveText = shouldPreserveNumericText(field, dbf, readValue);
    for (let i = 0; i < rows.length; i++) {
      const text = readValue(indices?.[i] ?? i);
      rows[i][name] = preserveText ? text || null : decodeValue(field.type, text);
    }
  }
  return rows;
}
