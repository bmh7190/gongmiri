import { csvPayload, type ExportFormat, type ExportPayload } from "../../domain/export-protocol";
import type { FeatureCollectionGeometry } from "../../domain/types";

export type CoordinateTarget = "wgs84" | "source";

type ExportOptions = {
  collection: FeatureCollectionGeometry;
  fields: string[];
  format: ExportFormat;
  coordinateTarget: CoordinateTarget;
  sourceProjection: string | null;
};

// Build the potentially large row list only when the user submits the form.
export function buildExportPayload({
  collection, fields, format, coordinateTarget, sourceProjection,
}: ExportOptions): ExportPayload {
  if (format === "csv") return csvPayload(collection, fields);
  return {
    format,
    collection,
    fields,
    targetProjection: coordinateTarget === "source" ? sourceProjection : null,
  };
}
