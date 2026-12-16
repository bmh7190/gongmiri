import { expect, it } from "vitest";
import type { VisualizationSettings } from "../../domain/types";
import { resolveVisualizationSettings } from "./use-visualization";

const saved: VisualizationSettings = {
  colorMode: "continuous", categoryField: "group", numericField: "amount",
  numericScale: "quantile", pointSizeField: "amount", pointSizeRange: [4, 18], cluster: true,
};

it.each(["null", "mixed", "string"] as const)("ignores a formerly numeric %s field without losing the preference", dataType => {
  expect(resolveVisualizationSettings(saved, [{ name: "amount", dataType }], true)).toMatchObject({
    colorMode: "default", categoryField: null, numericField: null, pointSizeField: null,
  });
  expect(resolveVisualizationSettings(saved, [
    { name: "amount", dataType: "number" }, { name: "group", dataType: "string" },
  ], true)).toEqual(saved);
});

it("does not choose another numeric field or activate point styles on polygons", () => {
  expect(resolveVisualizationSettings(saved, [{ name: "other", dataType: "number" }], false))
    .toMatchObject({ colorMode: "continuous", numericField: null, pointSizeField: null, cluster: false });
});

it("retains a category field regardless of its column type", () => {
  expect(resolveVisualizationSettings({ ...saved, colorMode: "category" }, [
    { name: "group", dataType: "mixed" },
  ], false)).toMatchObject({ colorMode: "category", categoryField: "group" });
});
