import { describe, expect, it } from "vitest";
import type { FeatureCollectionGeometry } from "./types";
import JSZip from "jszip";
import shpwrite from "@mapbox/shp-write";
import { inspectZipEntries } from "./inspect-zip";

describe("ZIP inspection", () => {
  it("finds multiple layers with Korean names inside nested folders", async () => {
    const source: FeatureCollectionGeometry = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [127, 37] },
          properties: { name: "기준점" },
        },
        {
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: [[127, 37], [128, 38]],
          },
          properties: { name: "도로" },
        },
      ],
    };
    const zip = await shpwrite.zip(source, {
      folder: "중첩/공간자료",
      outputType: "uint8array",
      types: { point: "한글_점", polyline: "도로" },
    });
    const inspection = await inspectZipEntries(zip.slice().buffer);

    expect(inspection.hasValidLayer).toBe(true);
    expect(inspection.allProjectionsResolved).toBe(true);
    expect(inspection.detectedSridCode).toBe(4326);
    expect(inspection.layers.map((layer) => layer.name).sort())
      .toEqual(["도로", "한글_점"]);
    expect(inspection.layers.every((layer) => layer.missingEssential.length === 0))
      .toBe(true);
  });

  it("reports the exact essential files missing from a layer", async () => {
    const zip = new JSZip();
    zip.file("중첩/불완전.shp", Uint8Array.of(1, 2, 3), { binary: true });
    zip.file("중첩/불완전.cpg", "MS949");
    const bytes = await zip.generateAsync({ type: "uint8array", compression: "STORE" });
    const inspection = await inspectZipEntries(new Uint8Array(bytes).buffer);

    expect(inspection.hasValidLayer).toBe(false);
    expect(inspection.detectedEncoding).toBeUndefined();
    expect(inspection.layers).toHaveLength(1);
    expect(inspection.layers[0]).toMatchObject({
      name: "불완전",
      missingEssential: [".dbf", ".shx"],
    });
  });

  it("rejects a damaged ZIP instead of treating it as an empty archive", async () => {
    const damaged = Uint8Array.of(0x50, 0x4b, 0x03, 0x04, 0xff, 0xff);
    await expect(inspectZipEntries(damaged.buffer)).rejects.toThrow();
  });
});
