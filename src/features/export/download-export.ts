import type { ExportFormat } from "../../domain/export-protocol";
import type { ParseMode } from "../../domain/types";
import type { ExportScope } from "./export-scope";

export function exportFileName(fileName: string, mode: ParseMode, format: ExportFormat, scope: ExportScope = "all") {
  const base = fileName.replace(/\.zip$/i, "") || "gongmiri";
  const suffix = mode === "quick" ? (scope === "all" ? "sample" : `sample-${scope}`) : scope;
  return `${base}-${suffix}.${format}`;
}

export function downloadExport(content: ArrayBuffer, fileName: string, format: ExportFormat) {
  const type = format === "geojson" ? "application/geo+json;charset=utf-8" : "text/csv;charset=utf-8";
  const url = URL.createObjectURL(new Blob([content], { type }));
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
