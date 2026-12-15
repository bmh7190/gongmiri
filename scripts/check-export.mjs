import assert from "node:assert/strict";

// Inspect the actual Worker-produced Blob without writing to the user's Downloads folder.
export async function checkExport(cdp, waitFor) {
  const click = (selector) => cdp.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const visible = (selector) => waitFor(
    () => cdp.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`),
    selector,
  );
  await cdp.evaluate(`(() => {
    HTMLAnchorElement.prototype.click = function () {
      const fileName = this.download;
      fetch(this.href).then(response => response.text()).then(text => {
        window.exportResult = { fileName, text };
      });
    };
  })()`);

  async function save(format) {
    await cdp.evaluate("window.exportResult = null");
    await click(".react-table__export-button");
    await visible(".react-export-dialog[open]");
    if (format === "geojson") {
      await click(".react-export-dialog__format button:last-child");
      await visible(".react-export-dialog__setting select");
    }
    await click(".react-export-dialog__footer .is-primary");
    await waitFor(() => cdp.evaluate("Boolean(window.exportResult)"), format + " export");
    return cdp.evaluate("window.exportResult");
  }

  const csv = await save("csv");
  assert.equal(csv.fileName, "browser-fixture-all.csv");
  const lines = csv.text.split("\r\n");
  assert.equal(lines.length, 4);
  const fields = lines[0].split(",");
  assert.equal(fields[0], "feature_id");
  assert.deepEqual(lines.slice(1).map((line) => line.split(",")[fields.indexOf("id")]), ["A", "B", "C"]);

  await click(".dataset-controls__mode button:first-of-type");
  await visible(".dataset-controls__mode button:first-of-type.is-active:not(:disabled)");
  await visible(".react-table__grid");
  const geo = await save("geojson");
  assert.equal(geo.fileName, "browser-fixture-sample.geojson");
  const { features } = JSON.parse(geo.text);
  assert.deepEqual(features.map((feature) => feature.id), [1, 2, 3]);
  assert.deepEqual(features.map((feature) => feature.properties.id), ["A", "B", "C"]);
  const [lon, lat] = features[0].geometry.coordinates;
  assert.ok(Math.abs(lon - 126.800001) < 1e-10 && Math.abs(lat - 37.3) < 1e-10);
  await click(".react-table__column-manager summary");
  await click(".react-table__column-option input:checked");
  await click(".react-table__column-option input:checked");
  await click(".react-table__column-manager summary");
  await click(".react-table__export-button");
  await visible(".react-export-dialog[open]");
  const checked = () => cdp.evaluate("document.querySelectorAll('.react-export-dialog__field-list input:checked').length");
  const saveDisabled = () => cdp.evaluate("document.querySelector('.react-export-dialog__footer .is-primary').disabled");
  assert.equal(await checked(), 0);
  assert.equal(await saveDisabled(), true);
  await click(".react-export-dialog__field-list input");
  assert.equal(await checked(), 1);
  assert.equal(await saveDisabled(), false);
  console.log("Full CSV, Quick GeoJSON and hidden column checks passed.");
}
