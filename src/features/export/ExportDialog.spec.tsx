import { describe, expect, it } from "vitest";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { messages } from "../../locales/messages";
import { exportProjection, getSridOption, type ExportProjection } from "../../domain/srid";
import type { FeatureCollectionGeometry } from "../../domain/types";
import ExportDialog from "./ExportDialog";

const source: FeatureCollectionGeometry = {
  type: "FeatureCollection",
  features: [{
    type: "Feature",
    id: "feature-1",
    geometry: { type: "Point", coordinates: [127, 38] },
    properties: { name: "Seoul", score: 100 },
  }],
};

const createI18n = async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: "en",
    fallbackLng: "en",
    interpolation: { escapeValue: false },
    showSupportNotice: false,
    resources: { en: { translation: messages.en } },
  });
  return i18n;
};

const renderDialog = async (
  initialFormat: "csv" | "geojson",
  fields = ["score", "name"],
  sourceProjection: ExportProjection = { kind: "available", projection: getSridOption(5179)!.proj4, code: 5179 },
) => {
  const i18n = await createI18n();
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <ExportDialog
        collection={source}
        fileName="sample.zip"
        parseMode="full"
        sourceProjection={sourceProjection}
        allFields={["name", "score"]}
        defaultFields={fields}
        initialFormat={initialFormat}
        onClose={() => {}}
      />
    </I18nextProvider>,
  );
};

describe("ExportDialog", () => {
  const single = { allProjectionsResolved: true, mixedProjections: false, prjText: getSridOption(5186)!.proj4 };
  const mixed = { allProjectionsResolved: true, mixedProjections: true };
  const missing = { allProjectionsResolved: false, mixedProjections: false };
  const projection = getSridOption(5186)!.proj4;
  it.each([
    ["same PRJ", { ...single, detectedSridCode: 5186 }, null, projection, "EPSG:5186"],
    ["unnamed PRJ", single, null, projection, "Use file PRJ"],
    ["mixed PRJs", mixed, null, null, "Mixed source coordinate systems"],
    ["override all", mixed, 5186, projection, "EPSG:5186"],
    ["override missing only", { ...mixed, allProjectionsResolved: false }, 5186, null, "Mixed source coordinate systems"],
    ["all missing", missing, 5186, projection, "EPSG:5186"],
    ["unknown", missing, null, null, "Source coordinates unavailable"],
    ["manual WGS84", single, 4326, null, "Source coordinates · WGS84"],
    ["file WGS84", { ...single, prjText: getSridOption(4326)!.proj4, detectedSridCode: 4326 }, null, null, "Source coordinates · WGS84"],
  ] as const)("matches original-coordinate availability and explanation for %s", async (_, inspection, override, expected, label) => {
    const sourceOption = exportProjection(inspection, override);
    expect(sourceOption.projection).toBe(expected);
    const html = await renderDialog("geojson", ["score"], sourceOption);
    const option = html.match(/<option [^>]*value="source"[^>]*>[^<]*<\/option>/)?.[0];
    expect(option).toContain(label);
    expect(option?.includes("disabled")).toBe(expected === null);
    expect(html).toMatch(/<option [^>]*value="wgs84"[^>]*selected/);
  });

  it.each(["csv", "geojson"] as const)("does not reselect hidden fields for %s", async format => {
    const html = await renderDialog(format, []);
    expect(html).toContain("Included fields 0/2");
    expect(html).toContain("Select at least one column to export.");
    expect(html).toMatch(/class="is-primary" disabled/);
  });

  it("uses exactly the remaining visible fields", async () => {
    const html = await renderDialog("csv", ["score"]);
    expect(html).toContain("Included fields 1/2");
    expect(html.match(/checked=""/g)).toHaveLength(1);
  });

  it("shows CSV-specific settings without coordinate controls", async () => {
    const html = await renderDialog("csv");

    expect(html).toContain("Export data");
    expect(html).toContain("UTF-8 with BOM");
    expect(html).toContain("Save CSV");
    expect(html).toContain("Included fields 2/2");
    expect(html).not.toContain("Export scope");
    expect(html).not.toContain("Selected features");
    expect(html).not.toContain("GeoJSON coordinates");
  });

  it("shows coordinate controls only for GeoJSON", async () => {
    const html = await renderDialog("geojson");

    expect(html).toContain("GeoJSON coordinates");
    expect(html).toContain("Save GeoJSON");
    expect(html).not.toContain("UTF-8 with BOM");
  });
});
