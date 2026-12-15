import {
  ParserFailure,
  type ParseInput,
  type ParseProgress,
  type ParseRequest,
  type ParserWorkerMessage,
} from "../../domain/parser-protocol";
import type { ParsedDataset } from "../../domain/types";
import { runWorkerTask } from "../../shared/worker-task";

export function parseInWorker(
  input: ParseInput,
  signal: AbortSignal,
  onProgress: (progress: ParseProgress) => void,
) {
  return runWorkerTask<ParserWorkerMessage, ParsedDataset>({
    signal,
    errorMessage: "parseFailed",
    createWorker: () => new Worker(new URL("../../workers/parser.ts", import.meta.url), { type: "module" }),
    // Keep the original buffer in the viewer for re-parsing with new settings.
    request: (id): ParseRequest => ({ ...input, id }),
    receive(data) {
      if (data.status === "error") throw new ParserFailure(data.code, data.layer);
      if (data.status === "success") return data.dataset;
      onProgress(data);
    },
  });
}
