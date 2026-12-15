import { describe, expect, it } from "vitest";
import { compareAttributeValues } from "./attribute-rows";

describe("attribute sorting", () => {
  it("sorts numbers and keeps empty values last in ascending order", () => {
    expect([100, null, 80, 3].sort(compareAttributeValues)).toEqual([3, 80, 100, null]);
  });

  it("orders embedded numbers naturally and treats empty fields as equal", () => {
    expect(compareAttributeValues("A2", "A10")).toBeLessThan(0);
    expect(compareAttributeValues(null, "")).toBe(0);
  });
});
