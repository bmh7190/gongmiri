import { expect, it } from "vitest";
import type { FeatureCollectionGeometry } from "../../domain/types";
import { emptyQuery, rangeError, selectFeatures, type AttributeQuery } from "./attribute-query";

const columns = ["city", "name", "score"];
const data: FeatureCollectionGeometry = {
  type: "FeatureCollection",
  features: [
    { type: "Feature", id: 3, geometry: null, properties: { city: "서울시", name: "Alpha", score: 0 } },
    { type: "Feature", id: 7, geometry: null, properties: { city: "부산시", name: "서울역", score: -1.5 } },
    { type: "Feature", id: 8, geometry: null, properties: { city: null, name: " ", score: 15 } },
    { type: "Feature", id: 11, geometry: null, properties: {} },
  ],
};
function ids(change: Partial<AttributeQuery>) {
  return selectFeatures(data, columns, { ...emptyQuery, ...change }).features.map(f => f.id);
}

it("reuses the unfiltered collection and preserves matching feature identities", () => {
  expect(selectFeatures(data, columns, { ...emptyQuery, text: "  " })).toBe(data);
  const result = selectFeatures(data, columns, { ...emptyQuery, text: "  lPh  " });
  expect(result.features).toHaveLength(1);
  expect(result.features[0]).toBe(data.features[0]);
  expect(data.features).toHaveLength(4);
});

it("searches all or one attribute, including decomposed Korean", () => {
  expect(ids({ text: "서울".normalize("NFD") })).toEqual([3, 7]);
  expect(ids({ text: "서울", searchColumn: "name" })).toEqual([7]);
  expect(ids({ text: "0" })).toEqual([3]);
});

it("does not match inherited, null or absent properties", () => {
  expect(ids({ text: "null" })).toEqual([]);
  expect(ids({ text: "undefined" })).toEqual([]);
  expect(ids({ text: "function", searchColumn: "constructor" })).toEqual([]);
});

it("treats absent, blank and null as empty but includes zero among filled values", () => {
  expect(ids({ filterColumn: "name", presence: "empty" })).toEqual([8, 11]);
  expect(ids({ filterColumn: "city", presence: "empty" })).toEqual([8, 11]);
  expect(ids({ filterColumn: "score", presence: "filled" })).toEqual([3, 7, 8]);
});

it("combines search and inclusive, optionally open-ended numeric bounds", () => {
  const filterColumn = "score";
  expect(ids({ filterColumn, min: "-1.5", max: "0" })).toEqual([3, 7]);
  expect(ids({ filterColumn, min: "0" })).toEqual([3, 8]);
  expect(ids({ filterColumn, max: "-.5" })).toEqual([7]);
  expect(ids({ filterColumn, min: "0", max: "0", text: "서울" })).toEqual([3]);
  expect(ids({ filterColumn, min: "0", text: "부산" })).toEqual([]);
});

it("never coerces preserved numeric strings, empty attributes or booleans to numbers", () => {
  const values = ["9007199254740993", null, false, "", 0, Infinity];
  const result = selectFeatures({
    type: "FeatureCollection",
    features: values.map(score => ({ type: "Feature", geometry: null, properties: { score } })),
  }, columns, { ...emptyQuery, filterColumn: "score", min: "0" });
  expect(result.features.map(f => f.properties?.score)).toEqual([0]);
});

it("rejects inverted ranges and non-decimal or non-finite bounds", () => {
  const filter = { ...emptyQuery, filterColumn: "score", min: "1", max: "0" };
  expect(rangeError(filter)).toBe("reversedRange");
  expect(ids(filter)).toEqual([]);
  for (const min of ["1e400", "0xFF", "not a number"]) {
    expect(rangeError({ ...filter, min })).toBe("invalidNumber");
    expect(ids({ ...filter, min })).toEqual([]);
  }
});
