import { expect, it } from "vitest";
import type { VisualizationConfig } from "../../domain/types";
import { buildColor } from "./map-style";

const config: VisualizationConfig = {
  colorMode: "continuous",
  categoryField: null, categoryStops: [],
  numericField: "score", numericScale: "quantile", numericDomain: [3, 3],
  numericStops: [{ value: 3, color: "#111111" }],
  pointSizeField: null, pointSizeRange: [4, 18], pointSizeStops: null,
  cluster: false,
};

it("uses a flat color for constant numeric data and falls back for an empty field", () => {
  expect(buildColor(config, "red")).toBe("#111111");
  expect(buildColor({ ...config, numericStops: [] }, "red")).toBe("red");
});

it("keeps category values separate from the Other fallback", () => {
  expect(buildColor({
    ...config, colorMode: "category", categoryField: "name",
    categoryStops: [
      { value: "A", color: "red", count: 8, ratio: 0.8 },
      { value: "Other", color: "blue", count: 2, ratio: 0.2, isOther: true },
    ],
  }, "gray")).toEqual([
    "match", ["to-string", ["coalesce", ["get", "name"], ""]], "A", "red", "blue",
  ]);
});
