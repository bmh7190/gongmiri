import { expect, it } from "vitest";
import type { VisualizationConfig } from "../../domain/types";
import { createExpression, latest, type StylePropertySpecification } from "@maplibre/maplibre-gl-style-spec";
import { buildNumericStops } from "../../domain/visualization";
import { collection } from "../../domain/test-fixtures";
import { applyVisualization, buildColor } from "./map-style";

const config: VisualizationConfig = {
  colorMode: "continuous",
  categoryField: null, categoryStops: [],
  numericField: "score", numericScale: "quantile", numericDomain: [3, 3],
  numericStops: [{ value: 3, color: "#111111" }],
  pointSizeField: null, pointSizeRange: [4, 18], pointSizeStops: null,
  cluster: false,
};

function evaluator(value: unknown, property: "circle-color" | "circle-radius") {
  const compiled = createExpression(value, latest.paint_circle[property] as StylePropertySpecification);
  if (compiled.result === "error") throw new Error(compiled.value.map(error => error.message).join(", "));
  return (properties: Record<string, unknown>) =>
    compiled.value.evaluate({ zoom: 5 }, { type: "Point", properties });
}

it("uses a flat color for constant numeric data and falls back for an empty field", () => {
  const color = evaluator(buildColor(config, "red"), "circle-color");
  expect(String(color({ score: 3 }))).toBe("rgba(17,17,17,1)");
  expect(String(color({}))).toBe("rgba(148,163,184,1)");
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

it("compiles adjacent large integers as a valid MapLibre color expression", () => {
  const data = collection(2);
  const max = Number.MAX_SAFE_INTEGER;
  data.features[0].properties = { score: max - 1 };
  data.features[1].properties = { score: max };
  const { stops, domain } = buildNumericStops(data, "score", "equal");
  const color = evaluator(buildColor({ ...config, numericStops: stops, numericDomain: domain }, "red"), "circle-color");
  expect(String(color({ score: max }))).not.toBe(String(color({ score: max - 1 })));
});

it("distinguishes absent and blank values from zero on regular and clustered points", () => {
  const paints = new Map<string, unknown[]>();
  applyVisualization({
    setPaintProperty(_layer: string, key: string, value: unknown) {
      paints.set(key, [...(paints.get(key) ?? []), value]);
    },
    setLayoutProperty() {},
  } as unknown as Parameters<typeof applyVisualization>[0], {
    ...config, numericDomain: [-10, 10],
    numericStops: [{ value: -10, color: "black" }, { value: 10, color: "white" }],
    pointSizeField: "score",
    pointSizeStops: [{ value: -10, radius: 4 }, { value: 10, radius: 18 }],
  });
  for (const key of ["circle-radius", "circle-color"] as const) {
    const values = paints.get(key)!;
    expect(values).toHaveLength(2);
    for (const value of values) {
      const evaluate = evaluator(value, key);
      const zero = String(evaluate({ score: 0 }));
      if (key === "circle-radius") expect(zero).toBe("11");
      for (const props of [{}, { score: null }, { score: "" }, { score: " " }]) {
        const missing = String(evaluate(props));
        expect(missing).toBe(key === "circle-radius" ? "4" : "rgba(148,163,184,1)");
        expect(missing).not.toBe(zero);
      }
    }
  }
});
