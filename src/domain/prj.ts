import proj4 from "proj4";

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
