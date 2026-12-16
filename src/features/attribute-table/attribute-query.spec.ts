import { expect, it } from "vitest";
import type { FeatureCollectionGeometry } from "../../domain/types";
import { emptyQuery, selectFeatures, type AttributeQuery } from "./attribute-query";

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
