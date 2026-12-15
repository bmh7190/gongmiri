import type { ExportPayload, ExportRequest, ExportWorkerMessage } from "../../domain/export-protocol";
import { runWorkerTask } from "../../shared/worker-task";

export function exportInWorker(payload: ExportPayload, signal: AbortSignal) {
  return runWorkerTask<ExportWorkerMessage, ArrayBuffer>({
    signal,
    errorMessage: "exportFailed",
    createWorker: () => new Worker(new URL("../../workers/exporter.ts", import.meta.url), { type: "module" }),
    request: (id): ExportRequest => ({ ...payload, id }),
    receive(message) {
      if (message.status === "error") throw new Error("exportFailed");
      return message.buffer;
    },
  });
}
