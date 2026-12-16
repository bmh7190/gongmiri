import { useEffect, useRef, useState } from "react";
import { ParserFailure, type ParseInput, type ParseProgress, type ParseSettings } from "../../domain/parser-protocol";
import type { ParsedDataset, ZipInspection } from "../../domain/types";
import type { InvalidZipIssue } from "../../features/invalid-zip/InvalidZipDialog";
import { parseInWorker } from "./parser-client";

type Source = { fileId: number; inspection: ZipInspection; input: ParseInput };
type DatasetState =
  | { phase: "empty" | "reading" }
  | { phase: "invalid"; issue: InvalidZipIssue }
  | { phase: "chooseSrid"; source: Source }
  | { phase: "parsing"; source: Source; progress?: ParseProgress }
  | { phase: "ready"; source: Source; dataset: ParsedDataset }
  | { phase: "error"; source?: Source; errorKey: string; layer?: string };

export function useDataset() {
  const [state, setState] = useState<DatasetState>({ phase: "empty" });
  const fileId = useRef(0);
  const current = useRef<AbortController | null>(null);
  const source = "source" in state ? state.source : undefined;

  useEffect(() => () => current.current?.abort(), []);

  function beginJob() {
    current.current?.abort();
    current.current = new AbortController();
    return current.current.signal;
  }

  async function run(next: Source) {
    if (!next.inspection.allProjectionsResolved && !next.input.srid) {
      setState({ phase: "chooseSrid", source: next });
      return;
    }
    const signal = beginJob();
    setState({ phase: "parsing", source: next });
    try {
      const dataset = await parseInWorker(next.input, signal, (progress) => {
        setState({ phase: "parsing", source: next, progress });
      });
      if (signal.aborted) return;
      const input = { ...next.input, mode: dataset.mode, allowAutoQuick: false };
      setState({ phase: "ready", source: { ...next, input }, dataset });
    } catch (error) {
      if (signal.aborted) return;
      const failure = error instanceof ParserFailure ? error : undefined;
      const errorKey = failure && failure.code !== "parseFailed"
        ? "error." + failure.code : "error.workerFailed";
      setState({ phase: "error", source: next, errorKey, layer: failure?.layer });
    }
  }

  async function openFile(file: File) {
    const signal = beginJob();
    if (!/\.zip$/i.test(file.name)) {
      setState({ phase: "error", errorKey: "error.zipOnly" });
      return;
    }
    setState({ phase: "reading" });
    try {
      const [buffer, { inspectZipEntries }] = await Promise.all([
        file.arrayBuffer(), import("../../domain/inspect-zip"),
      ]);
      if (signal.aborted) return;
      const inspection = await inspectZipEntries(buffer);
      if (signal.aborted) return;
      if (!inspection.hasValidLayer) {
        setState({ phase: "invalid", issue: { fileName: file.name, layers: inspection.layers } });
        return;
      }
      const input: ParseInput = {
        buffer, fileName: file.name, fileBytes: file.size,
        encoding: "auto", srid: null, mode: "full", allowAutoQuick: true,
      };
      void run({ fileId: ++fileId.current, inspection, input });
    } catch {
      if (!signal.aborted) setState({ phase: "error", errorKey: "error.zipReadFailed" });
    }
  }

  function changeSettings(change: Partial<ParseSettings>) {
    if (!source) return;
    if (change.mode === source.input.mode && !source.input.allowAutoQuick) return;
    const input = { ...source.input, ...change };
    if (change.mode) input.allowAutoQuick = false;
    void run({ ...source, input });
  }

  function cancel() {
    current.current?.abort();
    if (state.phase === "reading") {
      setState({ phase: "error", errorKey: "error.readCancelled" });
      return;
    }
    setState({ phase: "error", errorKey: "error.cancelled", source });
  }

  return {
    state,
    source,
    openFile,
    cancel,
    changeSettings,
    retry: () => { if (source) void run(source); },
    closeInvalid: () => setState({ phase: "empty" }),
  };
}
