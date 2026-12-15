/// <reference lib="webworker" />

import { parseArchive } from "../domain/parse-archive";
import { ParserFailure, type ParseRequest, type ParserWorkerMessage } from "../domain/parser-protocol";
import { logWarn } from "../shared/logger";

function send(message: ParserWorkerMessage) {
  postMessage(message);
}

self.addEventListener("message", async ({ data }: MessageEvent<ParseRequest>) => {
  const { id } = data;
  try {
    const dataset = await parseArchive(data, (progress) => {
      send({ id, status: "progress", ...progress });
    });
    send({ id, status: "success", dataset });
  } catch (error) {
    const code = error instanceof ParserFailure ? error.code : "parseFailed";
    logWarn("[worker] parse failure", { id, code, error });
    send({ id, status: "error", code, layer: error instanceof ParserFailure ? error.layer : undefined });
  }
});
