import { describe, expect, it } from "vitest";
import type { FeatureCollectionGeometry } from "./types";
import { computeBounds, ensureFeatureIds } from "./feature-collection";

describe("feature collections", () => {
  it("keeps the internal row key out of the DBF properties", () => {
    const input: FeatureCollectionGeometry = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [127, 37] },
          properties: { OBJECTID: 42 },
        },
      ],
    };
    ensureFeatureIds(input);
    expect(input.features[0]?.id).toBe(1);
    expect(input.features[0]?.properties).toEqual({ OBJECTID: 42 });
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
