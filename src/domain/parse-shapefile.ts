import type { Geometry, Position } from "geojson";
import proj4 from "proj4";
import { parseShp } from "shpjs";
import { computeBounds, refreshBounds } from "./feature-collection";

const MULTIPOINT_Z = 18;

// shpjs 6.2.0 reads single-point Z values four bytes too late. Use one layout
// for all MultiPointZ records, independent of the optional trailing M block.
function parseMultiPointZ(buffer: ArrayBuffer, projection?: string): (Geometry | null)[] {
  const file = new DataView(buffer);
  const transform = projection ? proj4(projection) : undefined;
  const geometries: (Geometry | null)[] = [];
  let offset = 100;
  while (offset < file.byteLength) {
    const length = file.getUint32(offset + 4) * 2;
    const record = new DataView(buffer, offset + 8, length);
    offset += 8 + length;
    const type = record.getUint32(0, true);
    if (type === 0) {
      geometries.push(null);
      continue;
    }
    if (type !== MULTIPOINT_Z) throw new Error("invalidMultiPointZ");
    const count = record.getUint32(36, true);
    if (!count) {
      geometries.push(null);
      continue;
    }

    // Esri table 13: XY pairs start at byte 40, followed by Zmin, Zmax and Z values.
    const zStart = 40 + 16 * count + 16;
    if (zStart + 8 * count > length) throw new Error("invalidMultiPointZ");
    const points: Position[] = [];
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < count; i++) {
      const xy = [record.getFloat64(40 + i * 16, true), record.getFloat64(48 + i * 16, true)];
      const [x, y] = transform ? transform.inverse(xy) : xy;
      const z = record.getFloat64(zStart + 8 * i, true);
      if (!Number.isFinite(z)) throw new Error("invalidMultiPointZ");
      points.push([x, y, z]);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const geometry: Geometry = count === 1
      ? { type: "Point", coordinates: points[0] }
      : { type: "MultiPoint", coordinates: points };
    const bounds = computeBounds(geometry);
    if (bounds) geometry.bbox = [...bounds[0], minZ, ...bounds[1], maxZ];
    geometries.push(geometry);
  }
  return geometries;
}

export function parseShapefileGeometries(
  buffer: ArrayBuffer,
  sourceProjection?: string,
): (Geometry | null)[] {
  const type = new DataView(buffer).getUint32(32, true);
  if (type === MULTIPOINT_Z) return parseMultiPointZ(buffer, sourceProjection);
  const geometries = parseShp(buffer, sourceProjection);
  // shpjs projects the two opposite corners of the source box. In WGS84
  // another vertex may now be the northernmost or southernmost point.
  if (sourceProjection) {
    for (const geometry of geometries) {
      if (geometry?.bbox) refreshBounds(geometry);
    }
  }
  return geometries;
}
