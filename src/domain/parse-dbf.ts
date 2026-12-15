import { parseDbf } from "shpjs";
import { parseEncodingLabel } from "./inspect-zip";
import type { EncodingOption, TextEncoding } from "./types";

const textEncoder = new TextEncoder();

export function resolveDbfEncoding(cpg: string | undefined, choice: EncodingOption): TextEncoding {
  if (choice !== "auto") return choice;
  return parseEncodingLabel(cpg ?? "") ?? "utf-8";
}

export function parseDbfProperties(
  buffer: ArrayBuffer,
  cpg: string | undefined,
  choice: EncodingOption,
): GeoJSON.GeoJsonProperties[] {
  const encoding = resolveDbfEncoding(cpg, choice);
  const decoderLabel = encoding === "utf-8" ? "utf-8" : "euc-kr";
  return parseDbf(buffer, textEncoder.encode(decoderLabel));
}
