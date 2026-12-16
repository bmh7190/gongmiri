import { detectSridFromPrj } from "./srid";
import { projectionKey, usablePrj } from "./prj";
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
  const entries = await indexZip(buffer);
  const complete = entries.filter(isCompleteLayer);
  const projections = new Map<string, string>();
  const unresolvedLayers: string[] = [];
  const encodings = new Set<TextEncoding | undefined>();
  // Orphan sidecars can be reported but must not supply metadata to a different layer.
  for (const layer of complete) {
    const prj = usablePrj(await readText(layer.prj));
    if (prj) projections.set(projectionKey(prj), prj);
    else unresolvedLayers.push(layer.path);
    encodings.add(parseEncodingLabel(await readText(layer.cpg) ?? ""));
  }
  const allProjectionsResolved = complete.length > 0 && unresolvedLayers.length === 0;
  const prjText = allProjectionsResolved && projections.size === 1
    ? projections.values().next().value
    : undefined;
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
        hasPrjFile: Boolean(layer.prj),
        hasQix: Boolean(layer.qix),
        hasSbn: Boolean(layer.sbn),
        hasSbx: Boolean(layer.sbx),
        missingEssential: missingFiles(layer),
      };
    }),
    hasValidLayer: complete.length > 0,
    hasCpg: entries.some((layer) => layer.cpg),
    allProjectionsResolved,
    unresolvedLayers,
    mixedProjections: projections.size > 1 || (projections.size > 0 && !allProjectionsResolved),
    detectedEncoding: encodings.size === 1 ? [...encodings][0] : undefined,
    detectedSridCode: prjText ? detectSridFromPrj(prjText) : undefined,
    prjText,
  };
}
