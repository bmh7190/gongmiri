import type { ExportFormat } from "../../domain/export-protocol";
import type { ParseMode } from "../../domain/types";

export function exportFileName(fileName: string, mode: ParseMode, format: ExportFormat) {
  const base = fileName.replace(/\.zip$/i, "") || "gongmiri";
  return `${base}-${mode === "quick" ? "sample" : "all"}.${format}`;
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
