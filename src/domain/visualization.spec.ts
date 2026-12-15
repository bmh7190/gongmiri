import { describe, expect, it } from "vitest";
import { buildCategoryStops, buildNumericStops } from "./visualization";
import { collection } from "./test-fixtures";

describe("visualization stops", () => {
  it("builds an equal-interval numeric domain", () => {
    const result = buildNumericStops(collection(5), "value", "equal");
    expect(result.domain).toEqual([0, 4]);
    expect(result.stops[0]?.value).toBe(0);
    expect(result.stops[result.stops.length - 1]?.value).toBe(4);
  });

  it("groups category values outside the requested limit", () => {
    const stops = buildCategoryStops(collection(6), "group", 1);
    expect(stops).toHaveLength(2);
    expect(stops[1]).toMatchObject({ count: 3, isOther: true });
  });
});
