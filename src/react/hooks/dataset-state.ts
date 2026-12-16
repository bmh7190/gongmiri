import { ParserFailure, type ParseInput, type ParseProgress, type ParseSettings } from "../../domain/parser-protocol";
import type { InvalidZipIssue, ParsedDataset, ZipInspection } from "../../domain/types";

export type DatasetSource = { fileId: number; inspection: ZipInspection; input: ParseInput };

export type DatasetState =
  | { phase: "empty" | "reading" }
  | { phase: "invalid"; issue: InvalidZipIssue }
  | { phase: "chooseSrid"; source: DatasetSource }
  | { phase: "parsing"; source: DatasetSource; progress?: ParseProgress }
  | { phase: "ready"; source: DatasetSource; dataset: ParsedDataset }
  | { phase: "error"; source?: DatasetSource; errorKey: string; layer?: string };

type DatasetAction =
  | { type: "read" }
  | { type: "invalid"; issue: InvalidZipIssue }
  | { type: "dismissInvalid" }
  | { type: "readFailed"; errorKey: "error.zipOnly" | "error.zipReadFailed" }
  | { type: "chooseSrid" | "parse"; source: DatasetSource }
  | { type: "progress"; progress: ParseProgress }
  | { type: "parsed"; dataset: ParsedDataset }
  | { type: "parseFailed"; error: unknown }
  | { type: "cancel" };

export function changeSourceSettings(source: DatasetSource, change: Partial<ParseSettings>): DatasetSource {
  const input = { ...source.input, ...change };
  if (change.mode) input.allowAutoQuick = false;
  return { ...source, input };
}

export function datasetReducer(state: DatasetState, action: DatasetAction): DatasetState {
  switch (action.type) {
    case "read":
      return { phase: "reading" };
    case "invalid":
      return { phase: "invalid", issue: action.issue };
    case "dismissInvalid":
      return { phase: "empty" };
    case "readFailed":
      return { phase: "error", errorKey: action.errorKey };
    case "chooseSrid":
      return { phase: "chooseSrid", source: action.source };
    case "parse":
      return { phase: "parsing", source: action.source };
    case "progress":
      return state.phase === "parsing" ? { ...state, progress: action.progress } : state;
    case "parsed": {
      if (state.phase !== "parsing") return state;
      const source = changeSourceSettings(state.source, { mode: action.dataset.mode });
      return { phase: "ready", source, dataset: action.dataset };
    }
    case "parseFailed": {
      if (state.phase !== "parsing") return state;
      const failure = action.error instanceof ParserFailure ? action.error : undefined;
      const errorKey = failure && failure.code !== "parseFailed"
        ? "error." + failure.code : "error.workerFailed";
      return { phase: "error", source: state.source, errorKey, layer: failure?.layer };
    }
    case "cancel":
      if (state.phase === "reading") return { phase: "error", errorKey: "error.readCancelled" };
      if (state.phase === "parsing") return { phase: "error", errorKey: "error.cancelled", source: state.source };
      return state;
  }
}
