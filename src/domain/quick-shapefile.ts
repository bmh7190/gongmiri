import { ParserFailure } from "./parser-protocol";

export type ShapefileScale = {
  physicalRecordCount: number;
  activeCoordinateCount: number;
};

export type SampledShapefileLayer = {
  shp: ArrayBuffer;
  selectedIndices: number[];
};

const SHAPE_TYPE_POINT = new Set([1, 11, 21]);
const SHAPE_TYPE_LINE_OR_POLYGON = new Set([3, 5, 13, 15, 23, 25]);
const SHAPE_TYPE_MULTIPOINT = new Set([8, 18, 28]);

const readPhysicalRecordCount = (shx: ArrayBuffer): number =>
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
  isDeleted?: (index: number) => boolean,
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
  const physicalRecordCount = readPhysicalRecordCount(shx);
  let activeCoordinateCount = 0;
  let expectedOffset = 100;
  for (let index = 0; index < physicalRecordCount; index += 1) {
    const { offset, contentBytes } = recordLocation(shxView, index);
    // Confirm the row identity before using the SHX offset to pair geometry and attributes.
    if (offset !== expectedOffset || contentBytes < 4 || offset + 8 + contentBytes > shp.byteLength ||
      shpView.getInt32(offset) !== index + 1 || shpView.getInt32(offset + 4) * 2 !== contentBytes) {
      throw new ParserFailure("invalidIndex", layer);
    }
    if (!isDeleted?.(index)) activeCoordinateCount += recordCoordinateCount(shpView, offset, contentBytes);
    expectedOffset = offset + 8 + contentBytes;
  }
  if (expectedOffset !== shp.byteLength) throw new ParserFailure("invalidIndex", layer);
  return { physicalRecordCount, activeCoordinateCount };
};

export const createSampleIndices = (
  availableRecordCount: number,
  targetRecordCount: number,
): number[] => {
  if (availableRecordCount <= 0 || targetRecordCount <= 0) return [];
  if (availableRecordCount <= targetRecordCount) {
    return Array.from({ length: availableRecordCount }, (_, index) => index);
  }
  const stride = availableRecordCount / targetRecordCount;
  return Array.from(
    { length: targetRecordCount },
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
  const recordLocations = selectedIndices.map((index) => recordLocation(shxView, index));
  const totalBytes = 100 + recordLocations.reduce(
    (total, record) => total + 8 + record.contentBytes,
    0,
  );
  const output = new Uint8Array(totalBytes);
  output.set(source.subarray(0, Math.min(100, source.length)));
  const outputView = new DataView(output.buffer);
  outputView.setInt32(24, totalBytes / 2, false);
  let targetOffset = 100;
  recordLocations.forEach((record, recordIndex) => {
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

export const sampleShapefileLayer = (
  shp: ArrayBuffer,
  shx: ArrayBuffer,
  targetRecordCount: number,
  activeIndices?: number[],
): SampledShapefileLayer => {
  let selectedIndices: number[];
  if (!activeIndices) {
    selectedIndices = createSampleIndices(readPhysicalRecordCount(shx), targetRecordCount);
  } else if (targetRecordCount >= activeIndices.length) {
    selectedIndices = activeIndices;
  } else {
    selectedIndices = createSampleIndices(activeIndices.length, targetRecordCount).map(i => activeIndices[i]);
  }
  return {
    shp: sampleShp(shp, shx, selectedIndices),
    selectedIndices,
  };
};
