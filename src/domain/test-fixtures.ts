import { iter } from "but-unzip";
import shpwrite from "@mapbox/shp-write";
import type { Geometry } from "geojson";
import type { FeatureCollectionGeometry } from "./types";

export const collection = (count: number): FeatureCollectionGeometry => ({
  type: "FeatureCollection",
  features: Array.from({ length: count }, (_, index) => ({
    type: "Feature",
    id: index,
    geometry: { type: "Point", coordinates: [index, index * 2] },
    properties: { value: index, group: index % 2 ? "odd" : "even" },
  })),
});

export async function createShpBuffer(geometry: Geometry) {
  const { shp } = await createShapefileLayer({
    type: "FeatureCollection",
    features: [{ type: "Feature", geometry, properties: { id: 1 } }],
  });
  return shp;
}

export const createShapefileLayer = async (source: FeatureCollectionGeometry): Promise<{
  shp: ArrayBuffer;
  shx: ArrayBuffer;
  dbf: ArrayBuffer;
}> => {
  const zip = await shpwrite.zip(source, { outputType: "uint8array" });
  const buffers: Partial<Record<"shp" | "shx" | "dbf", ArrayBuffer>> = {};
  for (const entry of iter(zip)) {
    const extension = entry.filename.toLowerCase().match(/\.(shp|shx|dbf)$/)?.[1] as
      | "shp"
      | "shx"
      | "dbf"
      | undefined;
    if (!extension) continue;
    const data = entry.read();
    const bytes = data instanceof Promise ? await data : data;
    buffers[extension] = Uint8Array.from(bytes).buffer;
  }
  if (!buffers.shp || !buffers.shx || !buffers.dbf) {
    throw new Error("Generated ZIP did not contain a complete layer");
  }
  return { shp: buffers.shp, shx: buffers.shx, dbf: buffers.dbf };
};

export function singleFieldDbf(type: "N" | "D", width: number, values: string[]) {
  const record = width + 1;
  const bytes = new Uint8Array(65 + record * values.length + 1);
  const view = new DataView(bytes.buffer);
  bytes.set([3, 126, 12, 15]);
  view.setUint32(4, values.length, true);
  view.setUint16(8, 65, true);
  view.setUint16(10, record, true);
  bytes.set(new TextEncoder().encode("VALUE"), 32);
  bytes[43] = type.charCodeAt(0);
  bytes[48] = width;
  bytes[64] = 13;
  values.forEach((s, i) => bytes.set(
    new TextEncoder().encode(" " + s.padStart(width)), 65 + i * record,
  ));
  bytes[bytes.length - 1] = 26;
  return bytes.buffer;
}
