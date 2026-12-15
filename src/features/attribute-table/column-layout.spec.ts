import { describe, expect, it } from "vitest";
import { initialLayout, resolveLayout, updateLayout } from "./column-layout";

describe("column layout", () => {
  const original = initialLayout(["name", "value", "id"]);
  const left = updateLayout(original, { type: "pin", id: "id", side: "start" });

  it("retains the pinned side when a hidden column is restored", () => {
    const hidden = updateLayout(left, { type: "toggle", id: "id" });
    expect(resolveLayout(hidden).visible).toEqual(["name", "value"]);
    expect(resolveLayout(updateLayout(hidden, { type: "showAll" })).visible)
      .toEqual(["id", "name", "value"]);
    expect(resolveLayout(original).visible).toEqual(["name", "value", "id"]);
  });

  it("moves a pin between sides without duplicates and toggles it off", () => {
    const right = updateLayout(left, { type: "pin", id: "id", side: "end" });
    expect(right.start).toEqual([]);
    expect(right.end).toEqual(["id"]);
    expect(updateLayout(right, { type: "pin", id: "id", side: "end" })).toEqual(original);
  });

  it("reorders within pinned groups without changing the source list", () => {
    const pinned = updateLayout(left, { type: "pin", id: "value", side: "start" });
    const moved = updateLayout(pinned, { type: "move", from: "value", to: "id" });
    expect(resolveLayout(moved).visible).toEqual(["value", "id", "name"]);
    expect(pinned.start).toEqual(["id", "value"]);
  });
});
