import proj4 from "proj4";
import type { SridCode, SridOption, ZipInspection } from "./types";

// EPSG:5191 (https://epsg.io/5191) uses a local pivot and coordinate-frame rotations.
// proj4js uses position-vector rotations about the geocentre. Reverse the rotations
// and translate by T + pivot - (1 + scale) * R * pivot before using +towgs84.
const KOREAN_1985 = "+ellps=bessel +towgs84=-114.619985,475.962970,675.018329,1.162,-2.347,-1.592,6.342";
const KGD2002 = "+ellps=GRS80 +towgs84=0,0,0";

function option(code: SridCode, description: string, projection: string): SridOption {
  return { code, name: `EPSG:${code}`, description, proj4: `${projection} +no_defs +type=crs` };
}

function belt(code: SridCode, name: string, lon: number, northing: number, datum: string) {
  return option(code, name,
    `+proj=tmerc +lat_0=38 +lon_0=${lon} +k=1 +x_0=200000 +y_0=${northing} ${datum} +units=m`);
}

export const SRID_OPTIONS = [
  belt(2098, "Korean 1985 / West Belt", 125, 500000, KOREAN_1985),
  option(3857, "WGS 84 / Pseudo-Mercator",
    "+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null"),
  option(4326, "WGS 84", "+proj=longlat +datum=WGS84"),
  belt(5174, "Korean 1985 / Modified Central Belt", 127.002890277778, 500000, KOREAN_1985),
  belt(5175, "Korean 1985 / Modified Central Belt Jeju", 127.002890277778, 550000, KOREAN_1985),
  belt(5176, "Korean 1985 / Modified East Belt", 129.002890277778, 500000, KOREAN_1985),
  option(5179, "KGD2002 / Unified CS",
    `+proj=tmerc +lat_0=38 +lon_0=127.5 +k=0.9996 +x_0=1000000 +y_0=2000000 ${KGD2002} +units=m`),
  belt(5181, "KGD2002 / Central Belt", 127, 500000, KGD2002),
  belt(5183, "KGD2002 / East Belt", 129, 500000, KGD2002),
  belt(5186, "KGD2002 / Central Belt 2010", 127, 600000, KGD2002),
];

const byCode = new Map(SRID_OPTIONS.map((item) => [item.code, item]));
export const getSridOption = (code: SridCode) => byCode.get(code);

// Only the outer CRS identifies the input. Nested datums, units and axes have their own IDs.
function rootEpsg(wkt: string): number | undefined {
  let depth = 0;
  for (const match of wkt.matchAll(/"(?:""|[^"])*"|(?:AUTHORITY|ID)\s*[\[(]\s*["']EPSG["']\s*,\s*["']?(\d+)\b|[\[\]()]/gi)) {
    const token = match[0];
    if (match[1] && depth === 1) return Number(match[1]);
    if (token === "]" || token === ")") depth--;
    else if (!token.startsWith('"')) depth++;
  }
  return undefined;
}

const normalizeName = (name: string) => name.toLowerCase()
  .replace(/[\s_/-]+/g, " ").trim()
  .replace(/^(?:korea 2000|kgd 2002) /, "kgd2002 ")
  .replace(/^(korean 1985 (?:modified )?)korea /, "$1")
  .replace(/^kgd2002 (?:korea )?unified (?:belt|cs)$/, "kgd2002 unified cs")
  .replace(/^kgd2002 korea /, "kgd2002 ");

export function detectSridFromPrj(prjText: string): SridCode | undefined {
  const code = rootEpsg(prjText);
  if (code !== undefined) return byCode.get(code as SridCode)?.code;

  const title = prjText.match(/^\s*(?:PROJCS|PROJCRS|GEOGCS|GEOGCRS|GEODCRS)\s*[\[(]\s*"([^"]+)"/i)?.[1];
  if (!title) return undefined;
  const name = normalizeName(title);
  if (/^(?:gcs )?wgs (?:1984|84)$/.test(name)) {
    return /^\s*PROJ/i.test(prjText) ? undefined : 4326;
  }
  if (name === "wgs 1984 web mercator auxiliary sphere") return 3857;
  return SRID_OPTIONS.find((item) => normalizeName(item.description) === name)?.code;
}

// Keep quoted names and projection parameters intact. WKT formatting is insignificant.
export function projectionKey(text: string): string {
  if (text.startsWith("+")) return text.replace(/\s+/g, " ");
  return text.replace(/"(?:""|[^"])*"|\s+/g, token => token.startsWith('"') ? token : "");
}

// shpjs silently disables reprojection on an invalid PRJ. Validate before passing it on.
export function usablePrj(text?: string): string | undefined {
  if (!text) return undefined;
  try {
    proj4(text);
    return text;
  } catch {
    return undefined;
  }
}

// ESRI WKT often omits the datum shift for Korean 1985. Use the same definition
// in both directions so a file PRJ and a manually selected CRS stay consistent.
export function projectionFromPrj(text: string): string {
  const code = detectSridFromPrj(text);
  if (code === 2098 || code === 5174 || code === 5175 || code === 5176) {
    return getSridOption(code)!.proj4;
  }
  return text;
}

export function exportProjection(inspection: ZipInspection, override: SridCode | null) {
  if (inspection.mixedProjections && (!inspection.hasPrj || !override)) return null;
  if (override) return override === 4326 ? null : getSridOption(override)?.proj4 ?? null;
  if (!inspection.prjText || inspection.detectedSridCode === 4326) return null;
  return projectionFromPrj(inspection.prjText);
}
