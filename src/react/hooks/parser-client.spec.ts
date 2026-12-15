import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseInWorker } from "./parser-client";
import type { ParseInput, ParseRequest, ParserWorkerMessage } from "../../domain/parser-protocol";

const input: ParseInput = {
  buffer: new ArrayBuffer(1), fileName: "test.zip", fileBytes: 1,
  encoding: "auto", srid: null, mode: "full", allowAutoQuick: true,
};

class TestWorker {
  onmessage!: (event: { data: ParserWorkerMessage }) => void;
  onerror!: () => void;
  onmessageerror!: () => void;
  terminate = vi.fn();
  postMessage = vi.fn<(request: ParseRequest) => void>();
}

describe("parser client", () => {
  let worker: TestWorker;

  beforeEach(() => {
    worker = new TestWorker();
    vi.stubGlobal("Worker", vi.fn(function () { return worker; }));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it.each(["onerror", "onmessageerror"] as const)("settles the job on %s", async (event) => {
    const result = parseInWorker(input, new AbortController().signal, vi.fn());
    worker[event]();
    await expect(result).rejects.toThrow("parseFailed");
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it("rejects cancellation and ignores stale progress", async () => {
    const controller = new AbortController();
    const progress = vi.fn();
    const result = parseInWorker(input, controller.signal, progress);
    const { id } = worker.postMessage.mock.calls[0][0];
    const data = { id, status: "progress", code: "unzipping", percent: 5 } as const;
    worker.onmessage({ data: { ...data, id: id + 1 } });
    worker.onmessage({ data });
    controller.abort();
    worker.onmessage({ data });
    await expect(result).rejects.toMatchObject({ name: "AbortError" });
    expect(progress).toHaveBeenCalledOnce();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it("cleans up even if sending the buffer fails synchronously", async () => {
    worker.postMessage.mockImplementation(() => { throw new Error("clone failed"); });
    await expect(parseInWorker(input, new AbortController().signal, vi.fn())).rejects.toThrow("clone failed");
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});
