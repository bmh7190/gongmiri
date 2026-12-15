import type { FeatureCollectionGeometry, FeatureGeometry } from "./types";

export type ExportFormat = "geojson" | "csv";

export type CsvRow = Pick<FeatureGeometry, "id" | "properties">;

export type ExportPayload =
  | { format: "csv"; rows: CsvRow[]; fields: string[] }
  | {
      format: "geojson";
      collection: FeatureCollectionGeometry;
      fields: string[];
      targetProjection: string | null;
    };

export type ExportRequest = ExportPayload & { id: number };

export function csvPayload(collection: FeatureCollectionGeometry, fields: string[]): ExportPayload {
  const rows = collection.features.map(({ id, properties }) => ({ id, properties }));
  return { format: "csv", rows, fields };
}

export type ExportSuccess = {
  id: number;
  status: "success";
  buffer: ArrayBuffer;
};

export type ExportFailure = {
  id: number;
  status: "error";
};

export type ExportWorkerMessage = ExportSuccess | ExportFailure;
