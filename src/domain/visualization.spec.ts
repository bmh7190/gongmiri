import { describe, expect, it } from "vitest";
import { buildCategoryStops, buildNumericStops } from "./visualization";
import { summarizeCollection } from "./summarize-collection";
import { collection } from "./test-fixtures";

describe("visualization stops", () => {
  it("builds an equal-interval numeric domain", () => {
    const result = buildNumericStops(collection(5), "value", "equal");
    expect(result.domain).toEqual([0, 4]);
    expect(result.stops[0]?.value).toBe(0);
    expect(result.stops[result.stops.length - 1]?.value).toBe(4);
  });

  it("reads only the cached range for equal intervals", () => {
    const data = collection(5);
    const summary = { min: -4, max: 8, mean: 2 };
    Object.defineProperty(data, "features", {
      get() { throw new Error("Cached intervals must not read rows"); },
    });
    const result = buildNumericStops(data, { name: "value", numericSummary: summary }, "equal");
    expect(result.stops.map(stop => stop.value)).toEqual([-4, -1, 2, 5, 8]);
    expect(result.domain).toEqual([-4, 8]);
    expect(buildNumericStops(data, { name: "value", numericSummary: null }, "equal"))
      .toEqual({ stops: [], domain: null });
  });

  it.each([
    { values: [] }, { values: [10] }, { values: [2, 2, 2] }, { values: [10, null, -5, 1.5] },
  ])("preserves equal intervals for $values", ({ values }) => {
    const data = collection(values.length);
    values.forEach((value, i) => { data.features[i].properties = { value }; });
    const summary = summarizeCollection(data, "sample").columns[0]?.numericSummary ?? null;
    expect(buildNumericStops(data, { name: "value", numericSummary: summary }, "equal"))
      .toEqual(buildNumericStops(data, "value", "equal"));
  });

  it.each(["equal", "quantile"] as const)("ignores blank fields but keeps zero for %s", scale => {
    const data = collection(6);
    [0, 10, 20, null, " ", ""].forEach((v, i) => { data.features[i].properties = { value: v }; });
    const column = summarizeCollection(data, "test").columns[0];
    expect(column).toMatchObject({ dataType: "number", empty: 3 });
    const result = buildNumericStops(data, column, scale);
    expect(result.stops.map(stop => stop.value)).toEqual([0, 5, 10, 15, 20]);
    expect(buildNumericStops(data, "value", scale)).toEqual(result);
    data.features[0].properties = {};
    expect(buildNumericStops(data, "value", scale).domain).toEqual([10, 20]);
  });

  it.each(["equal", "quantile"] as const)("keeps both endpoint colors for adjacent integers in %s", scale => {
    const data = collection(2);
    const max = Number.MAX_SAFE_INTEGER;
    data.features[0].properties = { value: max - 1 };
    data.features[1].properties = { value: max };
    const { stops } = buildNumericStops(data, "value", scale, ["red", "orange", "yellow", "green", "blue"]);
    expect(stops).toEqual([{ value: max - 1, color: "red" }, { value: max, color: "blue" }]);
  });

  it("uses the actual distribution for quantiles regardless of cached extrema", () => {
    const data = collection(5);
    [100, 1, 4, 2, 3].forEach((value, i) => { data.features[i].properties = { value }; });
    const summary = { min: 1, max: 100, mean: 22 };
    const result = buildNumericStops(data, { name: "value", numericSummary: summary }, "quantile");
    expect(result.stops.map(stop => stop.value)).toEqual([1, 2, 3, 4, 100]);
  });

  it("retains custom palettes for equal intervals", () => {
    const result = buildNumericStops(collection(3), "value", "equal", ["red", "green"]);
    expect(result.stops).toEqual([{ value: 0, color: "red" }, { value: 2, color: "green" }]);
  });

  it("groups category values outside the requested limit", () => {
    const stops = buildCategoryStops(collection(6), "group", 1);
    expect(stops).toHaveLength(2);
    expect(stops[1]).toMatchObject({ count: 3, isOther: true });
  });
});
