import { describe, expect, it } from "vitest";
import type { FeatureCollectionGeometry } from "./types";
import { summarizeCollection } from "./summarize-collection";

describe("column summaries", () => {
  it("counts omitted properties as empty", () => {
    const input: FeatureCollectionGeometry = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [0, 0] },
          properties: { name: "present" },
        },
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [1, 1] },
          properties: {},
        },
      ],
    };
    const name = summarizeCollection(input, "sample.zip").columns[0];
    expect(name).toMatchObject({ filled: 1, empty: 1, fillRate: 50 });
  });

  it("summarizes sparse and single-value columns", () => {
    const input: FeatureCollectionGeometry = {
      type: "FeatureCollection",
      features: [
        { type: "Feature", geometry: { type: "Point", coordinates: [0, 0] }, properties: { constant: "same" } },
        { type: "Feature", geometry: { type: "Point", coordinates: [1, 1] }, properties: { constant: "same" } },
        { type: "Feature", geometry: { type: "Point", coordinates: [2, 2] }, properties: { sparse: "one" } },
        { type: "Feature", geometry: { type: "Point", coordinates: [3, 3] }, properties: {} },
      ],
    };
    const columns = summarizeCollection(input, "quality.zip").columns;
    const constant = columns.find((column) => column.name === "constant")!;
    const sparse = columns.find((column) => column.name === "sparse")!;
    expect(constant.uniqueCount).toBe(1);
    expect(sparse.fillRate).toBe(25);
  });

  it("detects mixed types and sorts by fill rate", () => {
    const input: FeatureCollectionGeometry = {
      type: "FeatureCollection",
      features: [
        { type: "Feature", geometry: { type: "Point", coordinates: [0, 0] }, properties: { name: "A", score: 10 } },
        { type: "Feature", geometry: { type: "Point", coordinates: [1, 1] }, properties: { name: "A", score: "bad" } },
        { type: "Feature", geometry: { type: "Point", coordinates: [2, 2] }, properties: { name: "A" } },
      ],
    };
    const columns = summarizeCollection(input, "columns.zip").columns;

    expect(columns[0])
      .toMatchObject({ name: "score", empty: 1, dataType: "mixed" });
    expect(columns.map((column) => column.name))
      .toEqual(["score", "name"]);
  });
});
