import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import shpwrite from "@mapbox/shp-write";
import JSZip from "jszip";

const distDir = fileURLToPath(new URL("../../dist", import.meta.url));

async function createZip(fixturePath, { useInvalidZip, useExport, useShortTable }) {
  if (useInvalidZip) {
    const zip = new JSZip();
    zip.file("README.txt", "This archive intentionally contains no Shapefile components.");
    await writeFile(fixturePath, await zip.generateAsync({ type: "nodebuffer" }));
    return;
  }
  const properties = (index) => Object.fromEntries([
    ["name", `Feature ${String(index + 1).padStart(3, "0")}`],
    ["group", `Group ${index % 8}`],
    ["score", index * 3],
    ["long_text", `${index}-${"W".repeat(320 + index * 3)}`],
    ...Array.from({ length: 9 }, (_, columnIndex) => [
      `column_${String(columnIndex + 1).padStart(2, "0")}`,
      `Value ${index}-${columnIndex}`,
    ]),
  ]);
  const collection = {
    type: "FeatureCollection",
    features: Array.from({ length: useExport ? 3 : useShortTable ? 6 : 44 }, (_, index) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [(useExport ? 126.800001 : 126.8) + (index % 30) * 0.01, 37.3 + Math.floor(index / 30) * 0.01],
      },
      properties: useExport ? { id: "ABC"[index], OBJECTID: 7 } : properties(index),
    })),
  };
  const zip = await shpwrite.zip(collection, { outputType: "uint8array" });
  await writeFile(fixturePath, Buffer.from(zip));
}

async function prepareExtension(temporaryDir, useGrantedDownloads) {
  if (!useGrantedDownloads) return distDir;
  const copyDir = path.join(temporaryDir, "extension-with-downloads");
  await cp(distDir, copyDir, { recursive: true });
  const extensionDir = await realpath(copyDir);
  const manifestPath = path.join(extensionDir, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifest.permissions = [...new Set([...(manifest.permissions ?? []), "downloads"])];
  manifest.optional_permissions = (manifest.optional_permissions ?? [])
    .filter((permission) => permission !== "downloads");
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return extensionDir;
}

const getUnpackedExtensionId = (extensionPath) => {
  const digest = createHash("sha256")
    .update(Buffer.from(extensionPath, process.platform === "win32" ? "utf16le" : "utf8"))
    .digest()
    .subarray(0, 16);
  return [...digest]
    .flatMap((byte) => [byte >> 4, byte & 15])
    .map((value) => String.fromCharCode(97 + value))
    .join("");
};

export async function prepareFixture(temporaryDir, options) {
  assert.ok(existsSync(path.join(distDir, "extension/viewer.html")), "Run npm run build first.");
  const extensionDir = await prepareExtension(temporaryDir, options.useGrantedDownloads);
  const fixturePath = path.join(temporaryDir, "browser-fixture.zip");
  await createZip(fixturePath, options);
  const extensionId = getUnpackedExtensionId(extensionDir);
  const viewerUrl = `chrome-extension://${extensionId}/extension/viewer.html`;
  return { temporaryDir, extensionDir, extensionId, viewerUrl, fixturePath };
}
