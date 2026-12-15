import { describe, expect, it } from "vitest";
import type { FeatureCollectionGeometry } from "./types";
import { computeBounds, createFeatureLookup } from "./feature-collection";

describe("feature collections", () => {
  it("looks up overlapping DBF identifiers by the original record position", () => {
    const input: FeatureCollectionGeometry = {
      type: "FeatureCollection",
      features: [1, 2].map(id => ({
        type: "Feature", id, geometry: null, properties: { OBJECTID: 42 },
      })),
    };
    const get = createFeatureLookup(input);
    expect(get("2")).toBe(input.features[1]);
    expect(get("42")).toBeUndefined();
  });

  it("computes bounds across nested geometries", () => {
    const input: FeatureCollectionGeometry = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [[[1, 2], [5, 2], [5, 8], [1, 2]]],
          },
          properties: {},
        },
      ],
    };
    expect(computeBounds(input)).toEqual([[1, 2], [5, 8]]);
  });
});
