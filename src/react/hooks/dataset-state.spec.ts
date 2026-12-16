import { expect, it } from "vitest";
import { ParserFailure } from "../../domain/parser-protocol";
import { collection } from "../../domain/test-fixtures";
import { summarizeCollection } from "../../domain/summarize-collection";
import type { ParsedDataset } from "../../domain/types";
import { changeSourceSettings, datasetReducer, type DatasetSource } from "./dataset-state";

const source: DatasetSource = {
  fileId: 1,
  input: {
    buffer: new ArrayBuffer(10), fileName: "city.zip", fileBytes: 10,
    encoding: "auto", srid: null, mode: "full", allowAutoQuick: true,
  },
  inspection: {
    layers: [], hasValidLayer: true, hasCpg: false, allProjectionsResolved: false,
    unresolvedLayers: ["roads"], mixedProjections: false,
  },
};
const points = collection(1);
const dataset: ParsedDataset = {
  collection: points, result: summarizeCollection(points, "city.zip"), mode: "quick",
  totalFeatures: 1, displayedFeatures: 1, coordinateCount: 1,
};
const reading = datasetReducer({ phase: "empty" }, { type: "read" });
const parsing = datasetReducer(reading, { type: "parse", source });

it("keeps automatic mode through projection selection until a mode is chosen", () => {
  const waiting = datasetReducer(reading, { type: "chooseSrid", source });
  expect(waiting).toEqual({ phase: "chooseSrid", source });
  const projected = changeSourceSettings(source, { srid: 5186 });
  expect(projected.input.allowAutoQuick).toBe(true);
  const manual = changeSourceSettings(projected, { mode: "full" });
  expect(manual.input).toMatchObject({ mode: "full", srid: 5186, allowAutoQuick: false });
  expect(source.input.srid).toBeNull();
});

it("uses the actual mode after automatic Quick and releases old results on a new read", () => {
  const progress = { code: "unzipping", percent: 5 } as const;
  const busy = datasetReducer(parsing, { type: "progress", progress });
  expect(busy).toEqual({ phase: "parsing", source, progress });
  const ready = datasetReducer(busy, { type: "parsed", dataset });
  expect(ready).toMatchObject({ phase: "ready", source: { input: { mode: "quick", allowAutoQuick: false } } });
  expect(datasetReducer(ready, { type: "read" })).toEqual({ phase: "reading" });
});

it("only offers retry after reading a usable source and ignores late completion", () => {
  expect(datasetReducer(reading, { type: "cancel" })).toEqual({ phase: "error", errorKey: "error.readCancelled" });
  const cancelled = datasetReducer(parsing, { type: "cancel" });
  expect(cancelled).toEqual({ phase: "error", source, errorKey: "error.cancelled" });
  expect(datasetReducer(cancelled, { type: "parsed", dataset })).toBe(cancelled);
  expect(datasetReducer(cancelled, { type: "parse", source })).toEqual(parsing);
});

it("retains layer details for parser errors and handles worker failures", () => {
  const error = new ParserFailure("invalidIndex", "roads");
  expect(datasetReducer(parsing, { type: "parseFailed", error })).toEqual({
    phase: "error", source, layer: "roads", errorKey: "error.invalidIndex",
  });
  expect(datasetReducer(parsing, { type: "parseFailed", error: new Error() }))
    .toMatchObject({ phase: "error", source, errorKey: "error.workerFailed" });
});
