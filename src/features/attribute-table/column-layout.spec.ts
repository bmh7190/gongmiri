import { describe, expect, it } from "vitest";
import { initialLayout, reconcileLayout, resolveLayout, updateLayout } from "./column-layout";

describe("column layout", () => {
  const original = initialLayout(["name", "value", "id"]);
  const left = updateLayout(original, { type: "pin", id: "id", side: "start" });

  it("keeps custom order, pins and hidden columns when fill rates change", () => {
    const moved = updateLayout(left, { type: "move", from: "value", to: "name" });
    const saved = updateLayout(moved, { type: "toggle", id: "name" });
    const restored = reconcileLayout(saved, ["id", "name", "value"]);
    expect(restored.order).toEqual(["value", "name", "id"]);
    expect(resolveLayout(restored).visible).toEqual(["id", "value"]);
    expect(reconcileLayout(undefined, ["id", "name", "value"]).hidden.size).toBe(0);
  });

  it("prunes missing fields, appends new ones and retains only valid pins", () => {
    const state = updateLayout(left, { type: "pin", id: "name", side: "end" });
    const hidden = updateLayout(state, { type: "toggle", id: "value" });
    const current = reconcileLayout(hidden, ["new", "name"]);
    expect(current).toEqual({ order: ["name", "new"], start: [], end: ["name"], hidden: new Set() });
    expect(resolveLayout(current).visible).toEqual(["new", "name"]);
  });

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
