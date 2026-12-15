import { ParserFailure } from "./parser-protocol";
import { readDbfHeader } from "./parse-dbf";

export type ShapefileScale = {
  records: number;
  coordinates: number;
};

export type SampledShapefileLayer = {
  shp: ArrayBuffer;
  dbf?: ArrayBuffer;
  selectedIndices: number[];
};

const SHAPE_TYPE_POINT = new Set([1, 11, 21]);
const SHAPE_TYPE_LINE_OR_POLYGON = new Set([3, 5, 13, 15, 23, 25]);
const SHAPE_TYPE_MULTIPOINT = new Set([8, 18, 28]);

const recordCount = (shx: ArrayBuffer): number =>
  Math.max(0, Math.floor((shx.byteLength - 100) / 8));

const recordLocation = (
  shxView: DataView,
  index: number,
): { offset: number; contentBytes: number } => ({
  offset: shxView.getInt32(100 + index * 8, false) * 2,
  contentBytes: shxView.getInt32(104 + index * 8, false) * 2,
});

const recordCoordinateCount = (
  shpView: DataView,
  offset: number,
  contentBytes: number,
): number => {
  const contentStart = offset + 8;
  if (contentBytes < 4 || contentStart + contentBytes > shpView.byteLength) return 0;
  const shapeType = shpView.getInt32(contentStart, true);
  if (SHAPE_TYPE_POINT.has(shapeType)) return 1;
  if (SHAPE_TYPE_LINE_OR_POLYGON.has(shapeType) && contentBytes >= 44) {
    return Math.max(0, shpView.getInt32(contentStart + 40, true));
  }
  if (SHAPE_TYPE_MULTIPOINT.has(shapeType) && contentBytes >= 40) {
    return Math.max(0, shpView.getInt32(contentStart + 36, true));
  }
  return 0;
};

export const inspectShapefileScale = (
  shp: ArrayBuffer,
  shx: ArrayBuffer,
  layer?: string,
): ShapefileScale => {
  const shpView = new DataView(shp);
  const shxView = new DataView(shx);
  for (const view of [shpView, shxView]) {
    if (view.byteLength < 100 || view.getInt32(0) !== 9994 ||
      view.getInt32(24) * 2 !== view.byteLength) {
      throw new ParserFailure("invalidIndex", layer);
    }
  }
  if ((shx.byteLength - 100) % 8 || shpView.getInt32(32, true) !== shxView.getInt32(32, true)) {
    throw new ParserFailure("invalidIndex", layer);
  }
  const records = recordCount(shx);
  let coordinates = 0;
  let expectedOffset = 100;
  for (let index = 0; index < records; index += 1) {
    const { offset, contentBytes } = recordLocation(shxView, index);
    // Confirm the row identity before using the SHX offset to pair geometry and attributes.
    if (offset !== expectedOffset || contentBytes < 4 || offset + 8 + contentBytes > shp.byteLength ||
      shpView.getInt32(offset) !== index + 1 || shpView.getInt32(offset + 4) * 2 !== contentBytes) {
      throw new ParserFailure("invalidIndex", layer);
    }
    coordinates += recordCoordinateCount(shpView, offset, contentBytes);
    expectedOffset = offset + 8 + contentBytes;
  }
  if (expectedOffset !== shp.byteLength) throw new ParserFailure("invalidIndex", layer);
  return { records, coordinates };
};

// Apportion the shared preview budget, reserving one row per non-empty layer when possible.
export function allocateSamples(counts: number[], limit: number): number[] {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (total <= limit) return counts;
  const active = counts.filter((count) => count > 0).length;
  const minimum = active <= limit ? 1 : 0;
  const remaining = limit - minimum * active;
  const population = total - minimum * active;
  let seen = 0;
  let assigned = 0;
  return counts.map((count) => {
    if (!count) return 0;
    seen += count - minimum;
    const cumulative = Math.floor(seen * remaining / population);
    const share = minimum + cumulative - assigned;
    assigned = cumulative;
    return share;
  });
}

export const createSampleIndices = (
  total: number,
  target: number,
): number[] => {
  if (total <= 0 || target <= 0) return [];
  if (total <= target) return Array.from({ length: total }, (_, index) => index);
  const stride = total / target;
  return Array.from(
    { length: target },
    (_, sampleIndex) => Math.floor(sampleIndex * stride),
  );
};

const sampleShp = (
  shp: ArrayBuffer,
  shx: ArrayBuffer,
  selectedIndices: number[],
): ArrayBuffer => {
  const source = new Uint8Array(shp);
  const shxView = new DataView(shx);
  const records = selectedIndices.map((index) => recordLocation(shxView, index));
  const totalBytes = 100 + records.reduce(
    (total, record) => total + 8 + record.contentBytes,
    0,
  );
  const output = new Uint8Array(totalBytes);
  output.set(source.subarray(0, Math.min(100, source.length)));
  const outputView = new DataView(output.buffer);
  outputView.setInt32(24, totalBytes / 2, false);
  let targetOffset = 100;
  records.forEach((record, recordIndex) => {
    const contentStart = record.offset + 8;
    const contentEnd = contentStart + record.contentBytes;
    if (record.offset < 100 || contentEnd > source.length) {
      throw new Error("invalidShapefileIndex");
    }
    outputView.setInt32(targetOffset, recordIndex + 1, false);
    outputView.setInt32(targetOffset + 4, record.contentBytes / 2, false);
    output.set(source.subarray(contentStart, contentEnd), targetOffset + 8);
    targetOffset += 8 + record.contentBytes;
  });
  return output.buffer;
};

const sampleDbf = (
  dbf: ArrayBuffer,
  selectedIndices: number[],
): ArrayBuffer => {
  const source = new Uint8Array(dbf);
  const { records, headerBytes, recordBytes } = readDbfHeader(dbf);
  const output = new Uint8Array(headerBytes + selectedIndices.length * recordBytes + 1);
  output.set(source.subarray(0, headerBytes));
  const outputView = new DataView(output.buffer);
  outputView.setUint32(4, selectedIndices.length, true);
  selectedIndices.forEach((sourceIndex, outputIndex) => {
    const sourceStart = headerBytes + sourceIndex * recordBytes;
    const sourceEnd = sourceStart + recordBytes;
    if (sourceIndex >= records) throw new Error("invalidDbfRecord");
    output.set(source.subarray(sourceStart, sourceEnd), headerBytes + outputIndex * recordBytes);
  });
  output[output.length - 1] = 0x1a;
  return output.buffer;
};

export const sampleShapefileLayer = (
  shp: ArrayBuffer,
  shx: ArrayBuffer,
  dbf: ArrayBuffer | undefined,
  target: number,
): SampledShapefileLayer => {
  const selectedIndices = createSampleIndices(recordCount(shx), target);
  return {
    shp: sampleShp(shp, shx, selectedIndices),
    dbf: dbf ? sampleDbf(dbf, selectedIndices) : undefined,
    selectedIndices,
  };
};
