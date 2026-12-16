import { createInstance } from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { expect, it } from "vitest";
import { summarizeCollection } from "../../domain/summarize-collection";
import { messages } from "../../locales/messages";
import ColumnQualityPanel, { columnWarnings } from "./ColumnQualityPanel";

function column(values: unknown[]) {
  return summarizeCollection({
    type: "FeatureCollection",
    features: values.map(value => ({ type: "Feature", geometry: null, properties: { district: value } })),
  }, "places.zip").columns[0];
}

it("requires strictly more than half empty and counts only non-empty distinct values", () => {
  expect(columnWarnings(column(["a", "b", "", null]))).toEqual([]);
  expect(columnWarnings(column(["a", "", " "]))).toEqual(["mostlyEmpty", "singleValue"]);
  expect(columnWarnings(column([null, ""]))).toEqual(["mostlyEmpty"]);
  expect(columnWarnings(column([0, 0, null]))).toEqual(["singleValue"]);
});

it("recognizes mixed types and skips the distinct count when tracking overflowed", () => {
  expect(columnWarnings(column(["a", 1]))).toEqual(["mixedType"]);
  expect(columnWarnings(column(Array.from({ length: 2001 }, (_, i) => i)))).toEqual([]);
});

it.each(["ko", "en"] as const)("shows localized warnings and labels Quick samples in %s", async lang => {
  const i18n = createInstance();
  await i18n.init({ lng: lang, showSupportNotice: false, resources: { [lang]: { translation: messages[lang] } } });
  const render = (mode: "full" | "quick") => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <ColumnQualityPanel columns={[column(["ok", "", ""])]} mode={mode} />
    </I18nextProvider>,
  );
  expect(render("quick")).toContain(messages[lang].summary.sampleQuality);
  expect(render("full")).not.toContain(messages[lang].summary.sampleQuality);
  expect(render("full")).toContain(messages[lang].summary.warning.mostlyEmpty);
  expect(render("full")).toContain(messages[lang].summary.warning.singleValue);
});
