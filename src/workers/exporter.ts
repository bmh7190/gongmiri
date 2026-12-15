/// <reference lib="webworker" />

import { createCsv, createGeoJson, prepareExportCollection } from "../domain/export-data";
import type {
  ExportFailure,
  ExportRequest,
  ExportSuccess,
} from "../domain/export-protocol";

const encoder = new TextEncoder();

self.addEventListener("message", (event: MessageEvent<ExportRequest>) => {
  const { id, fields } = event.data;
  try {
    const data = event.data;
    const content = data.format === "csv"
      ? createCsv(data.rows, fields)
      : createGeoJson(prepareExportCollection(data.collection, fields, data.targetProjection));
    const buffer = encoder.encode(content).buffer;
    const response: ExportSuccess = { id, status: "success", buffer };
    postMessage(response, { transfer: [buffer] });
  } catch {
    const response: ExportFailure = { id, status: "error" };
    postMessage(response);
  }
});
