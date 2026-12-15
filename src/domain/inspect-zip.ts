import { detectSridFromPrj } from "./srid";
import { indexZip, isCompleteLayer, missingFiles, readText } from "./zip-layers";
import type { TextEncoding, ZipInspection } from "./types";

export const parseEncodingLabel = (
  label: string,
): TextEncoding | undefined => {
  const normalized = label.trim().toLowerCase();
  if (normalized.includes("utf-8") || normalized.includes("utf8") || normalized === "65001") {
    return "utf-8";
  }
  if (
    normalized.includes("euc-kr") ||
    normalized.includes("euckr") ||
    normalized.includes("ksc") ||
    normalized.includes("5601")
  ) {
    return "euc-kr";
  }
  if (
    normalized.includes("949") ||
    normalized.includes("ms949") ||
    normalized.includes("uhc")
  ) {
    return "cp949";
  }
  return undefined;
};

export async function inspectZipEntries(buffer: ArrayBuffer): Promise<ZipInspection> {
  const entries = indexZip(buffer);
  const complete = entries.filter(isCompleteLayer);
  const projections = new Set<string | undefined>();
  const encodings = new Set<TextEncoding | undefined>();
  // Orphan sidecars can be reported but must not supply metadata to a different layer.
  for (const layer of complete) {
    projections.add(await readText(layer.prj));
    encodings.add(parseEncodingLabel(await readText(layer.cpg) ?? ""));
  }
  const prjText = projections.size === 1 ? [...projections][0] : undefined;
  const names = new Set<string>();
  const duplicates = new Set<string>();
  for (const { path } of entries) {
    const name = path.split("/").at(-1)!;
    if (names.has(name)) duplicates.add(name);
    names.add(name);
  }
  return {
    layers: entries.map((layer) => {
      const name = layer.path.split("/").at(-1)!;
      return {
        name: duplicates.has(name) ? layer.path : name,
        hasShp: Boolean(layer.shp),
        hasShx: Boolean(layer.shx),
        hasDbf: Boolean(layer.dbf),
        hasCpg: Boolean(layer.cpg),
        hasPrj: Boolean(layer.prj),
        hasQix: Boolean(layer.qix),
        hasSbn: Boolean(layer.sbn),
        hasSbx: Boolean(layer.sbx),
        missingEssential: missingFiles(layer),
      };
    }),
    hasValidLayer: complete.length > 0,
    hasCpg: entries.some((layer) => layer.cpg),
    hasPrj: complete.length > 0 && !projections.has(undefined),
    mixedProjections: projections.size > 1,
    detectedEncoding: encodings.size === 1 ? [...encodings][0] : undefined,
    detectedSridCode: prjText ? detectSridFromPrj(prjText) : undefined,
    prjText,
  };
}
