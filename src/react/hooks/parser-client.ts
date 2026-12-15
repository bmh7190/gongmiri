import type {
  ParseInput,
  ParseProgress,
  ParseRequest,
  ParserWorkerMessage,
} from "../../domain/parser-protocol";
import { ParserFailure } from "../../domain/parser-protocol";
import type { ParsedDataset } from "../../domain/types";

let nextJobId = 0;

// A worker owns exactly one parse. Termination also releases the decompressed ZIP.
export function parseInWorker(
  input: ParseInput,
  signal: AbortSignal,
  onProgress: (progress: ParseProgress) => void,
): Promise<ParsedDataset> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const id = ++nextJobId;
    const worker = new Worker(new URL("../../workers/parser.ts", import.meta.url), { type: "module" });

    function cleanup() {
      signal.removeEventListener("abort", abort);
      worker.terminate();
    }

    function fail(reason: unknown) {
      cleanup();
      reject(reason);
    }

    function abort() {
      fail(signal.reason);
    }

    signal.addEventListener("abort", abort, { once: true });
    worker.onerror = worker.onmessageerror = () => fail(new Error("parseFailed"));
    worker.onmessage = ({ data }: MessageEvent<ParserWorkerMessage>) => {
      if (signal.aborted || data.id !== id) return;
      if (data.status === "progress") {
        onProgress(data);
      } else if (data.status === "error") {
        fail(new ParserFailure(data.code, data.layer));
      } else {
        cleanup();
        resolve(data.dataset);
      }
    };
    try {
      // The original buffer stays in the viewer for re-parsing with new settings.
      worker.postMessage({ ...input, id } satisfies ParseRequest);
    } catch (error) {
      fail(error);
    }
  });
}
