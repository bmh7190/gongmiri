import { describe, expect, it } from "vitest";
import { filterFields, initialSelection, updateSelection } from "./field-selection";

describe("export fields", () => {
  const allFields = ["id", "area", "NAME", "주소"];
  const state = initialSelection({ allFields, defaultFields: ["주소", "id", "gone", "id"] });

  it("keeps visible fields first and drops missing and duplicate names", () => {
    expect(state.order).toEqual(["주소", "id", "NAME", "area"]);
    expect(state.selected).toEqual(["주소", "id"]);
  });

  it("does not select fields when the table hides everything", () => {
    const hidden = initialSelection({ allFields, defaultFields: [] });
    expect(hidden.selected).toEqual([]);
    const all = updateSelection(hidden, { type: "all" });
    expect(all.selected).toEqual(hidden.order);
    expect(updateSelection(all, { type: "clear" })).toEqual(hidden);
  });

  it("searches without changing the selection and reselects in the table order", () => {
    expect(filterFields(state.order, "  nAm  ", "en")).toEqual(["NAME"]);
    expect(filterFields(state.order, "주소", "ko")).toEqual(["주소"]);
    expect(filterFields(state.order, "missing", "ko")).toEqual([]);
    const without = updateSelection(state, { type: "toggle", field: "주소" });
    const added = updateSelection(without, { type: "toggle", field: "NAME" });
    const restored = updateSelection(added, { type: "toggle", field: "주소" });
    expect(restored.selected).toEqual(["주소", "id", "NAME"]);
    expect(state.selected).toEqual(["주소", "id"]);
    expect(filterFields(state.order, " ", "ko")).toEqual(state.order);
  });
});
