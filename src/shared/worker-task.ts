type WorkerTask<Message, Result> = {
  createWorker: () => Worker;
  request: (id: number) => { id: number };
  receive: (message: Message) => Result | undefined;
  signal: AbortSignal;
  errorMessage: string;
};

let nextId = 0;

// One worker owns one job. A progress message returns undefined and keeps it alive.
export function runWorkerTask<Message extends { id: number }, Result>({
  createWorker, request, receive, signal, errorMessage,
}: WorkerTask<Message, Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const id = ++nextId;
    const worker = createWorker();
    let finished = false;

    function cleanup() {
      finished = true;
      signal.removeEventListener("abort", abort);
      worker.terminate();
    }
    function fail(reason: unknown) {
      if (finished) return;
      cleanup();
      reject(reason);
    }
    function abort() {
      fail(signal.reason);
    }

    signal.addEventListener("abort", abort, { once: true });
    worker.onerror = worker.onmessageerror = () => fail(new Error(errorMessage));
    worker.onmessage = ({ data }: MessageEvent<Message>) => {
      if (finished || data.id !== id) return;
      try {
        const value = receive(data);
        if (value === undefined) return;
        cleanup();
        resolve(value);
      } catch (error) {
        fail(error);
      }
    };

    try {
      worker.postMessage(request(id));
    } catch (error) {
      fail(error);
    }
  });
}
