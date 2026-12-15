import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExportPayload, ExportRequest, ExportWorkerMessage } from "../../domain/export-protocol";
import { exportInWorker } from "./export-client";

const payload: ExportPayload = { format: "csv", rows: [], fields: ["seq"] };
class TestWorker {
  onmessage!: (event: { data: ExportWorkerMessage }) => void;
  onerror!: () => void;
  onmessageerror!: () => void;
  terminate = vi.fn();
  postMessage = vi.fn<(request: ExportRequest) => void>();

  finish(id = this.postMessage.mock.calls[0][0].id) {
    const buffer = new ArrayBuffer(4);
    this.onmessage({ data: { id, status: "success", buffer } });
    return buffer;
  }
}

describe("export worker jobs", () => {
  let workers: TestWorker[];
  beforeEach(() => {
    workers = [];
    vi.stubGlobal("Worker", vi.fn(function () {
      const worker = new TestWorker();
      workers.push(worker);
      return worker;
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each(["onerror", "onmessageerror"] as const)("retries with a new worker after %s", async event => {
    const first = exportInWorker(payload, new AbortController().signal);
    workers[0][event]();
    await expect(first).rejects.toThrow("exportFailed");
    expect(workers[0].terminate).toHaveBeenCalledOnce();
    const retry = exportInWorker(payload, new AbortController().signal);
    const expected = workers[1].finish();
    await expect(retry).resolves.toBe(expected);
    expect(workers[1].terminate).toHaveBeenCalledOnce();
  });

  it("ignores a cancelled job and mismatched IDs when saving again", async () => {
    const controller = new AbortController();
    const first = exportInWorker(payload, controller.signal);
    controller.abort();
    const retry = exportInWorker(payload, new AbortController().signal);
    workers[0].finish();
    workers[1].finish(workers[0].postMessage.mock.calls[0][0].id);
    expect(workers[1].terminate).not.toHaveBeenCalled();
    const expected = workers[1].finish();
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    await expect(retry).resolves.toBe(expected);
    expect(workers[0].terminate).toHaveBeenCalledOnce();
  });

  it("rejects worker initialization errors and leaves the next job usable", async () => {
    vi.mocked(Worker).mockImplementationOnce(function () { throw new Error("startup"); });
    await expect(exportInWorker(payload, new AbortController().signal)).rejects.toThrow("startup");
    const retry = exportInWorker(payload, new AbortController().signal);
    await expect(retry).resolves.toBe(workers[0].finish());
  });
});
