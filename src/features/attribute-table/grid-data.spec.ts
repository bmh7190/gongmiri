import { expect, it } from "vitest";
import { formatCell } from "./cell-format";
import { estimateColumnWidths } from "./use-grid-columns";
import { sortGridRows } from "./use-grid-rows";

it("sorts by values without changing source order or assigning new IDs", () => {
  const rows = [
    { id: "9", properties: { score: 10 } },
    { id: "3", properties: { score: 2 } },
  ];
  const sort = { columnKey: "score", direction: "ASC" } as const;
  expect(sortGridRows(rows, sort).map(row => row.id)).toEqual(["3", "9"]);
  expect(sortGridRows(rows, { ...sort, direction: "DESC" })).toEqual(rows);
  expect(sortGridRows(rows)).toBe(rows);
  expect(rows.map(row => row.id)).toEqual(["9", "3"]);
});

it("estimates widths from the source sample, including headers and respecting both limits", () => {
  const rows = Array.from({ length: 800 }, (_, i) => ({
    id: String(i), properties: { label: i === 798 ? "x".repeat(80) : "", other: i === 799 ? "x".repeat(80) : "" },
  }));
  const widths = estimateColumnWidths(rows, ["label", "other"]);
  expect(widths.get("label")).toBe(280);
  expect(widths.get("other")).toBe(108);
  const header = "a".repeat(20);
  expect(estimateColumnWidths([], [header]).get(header)).toBe(168);
});

it("formats empty, numeric and structured values consistently", () => {
  expect([null, undefined, "", 0, 1.25, false, { a: 1 }].map(formatCell))
    .toEqual(["—", "—", "—", "0", "1.250", "false", '{"a":1}']);
  const cyclic: unknown[] = [];
  cyclic.push(cyclic);
  expect(formatCell(cyclic)).toBe("[object]");
});
