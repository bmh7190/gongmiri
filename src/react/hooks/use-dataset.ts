import { useEffect, useReducer, useRef } from "react";
import type { ParseSettings } from "../../domain/parser-protocol";
import { changeSourceSettings, datasetReducer, type DatasetSource } from "./dataset-state";
import { inspectDataset } from "./inspect-dataset";
import { parseInWorker } from "./parser-client";

export function useDataset() {
  const [state, dispatch] = useReducer(datasetReducer, { phase: "empty" });
  const fileId = useRef(0);
  const current = useRef<AbortController | null>(null);
  const source = "source" in state ? state.source : undefined;

  useEffect(() => () => current.current?.abort(), []);

  function beginJob() {
    current.current?.abort();
    current.current = new AbortController();
    return current.current.signal;
  }

  async function run(next: DatasetSource, signal = beginJob()) {
    if (!next.inspection.allProjectionsResolved && !next.input.srid) {
      dispatch({ type: "chooseSrid", source: next });
      return;
    }
    dispatch({ type: "parse", source: next });
    try {
      const dataset = await parseInWorker(next.input, signal, progress => {
        if (!signal.aborted) dispatch({ type: "progress", progress });
      });
      if (!signal.aborted) dispatch({ type: "parsed", dataset });
    } catch (error) {
      if (!signal.aborted) dispatch({ type: "parseFailed", error });
    }
  }

  async function openFile(file: File) {
    const signal = beginJob();
    if (!/\.zip$/i.test(file.name)) {
      dispatch({ type: "readFailed", errorKey: "error.zipOnly" });
      return;
    }
    dispatch({ type: "read" });
    try {
      const result = await inspectDataset(file, signal);
      if (signal.aborted) return;
      if (result.kind === "invalid") {
        dispatch({ type: "invalid", issue: result.issue });
        return;
      }
      void run({ fileId: ++fileId.current, input: result.input, inspection: result.inspection }, signal);
    } catch {
      if (!signal.aborted) dispatch({ type: "readFailed", errorKey: "error.zipReadFailed" });
    }
  }

  function changeSettings(change: Partial<ParseSettings>) {
    if (!source) return;
    if (change.mode === source.input.mode && !source.input.allowAutoQuick) return;
    void run(changeSourceSettings(source, change));
  }

  function cancel() {
    current.current?.abort();
    dispatch({ type: "cancel" });
  }

  return {
    state,
    source,
    openFile,
    cancel,
    changeSettings,
    retry: () => { if (source) void run(source); },
    closeInvalid: () => dispatch({ type: "dismissInvalid" }),
  };
}
