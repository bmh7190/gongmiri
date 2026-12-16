import assert from "node:assert/strict";
import { waitFor } from "./browser/cdp.mjs";

// Inspect the actual Worker-produced Blob without writing to the user's Downloads folder.
export async function checkExport(cdp) {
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
      await visible('.react-export-dialog__setting option[value="wgs84"]');
    }
    // Inspect the pending render before the worker can deliver its next message.
    const pending = await cdp.evaluate(`(async () => {
      const dialog = document.querySelector('.react-export-dialog');
      dialog.querySelector('.is-primary').click();
      await Promise.resolve();
      return {
        saving: dialog.querySelector('.is-primary').disabled,
        editable: dialog.querySelectorAll('.react-export-dialog__body :enabled').length,
        canCancel: dialog.querySelector('.react-export-dialog__footer button:first-child').matches(':enabled'),
      };
    })()`);
    assert.deepEqual(pending, { saving: true, editable: 0, canCancel: true });
    await waitFor(() => cdp.evaluate("Boolean(window.exportResult)"), format + " export");
    return cdp.evaluate("window.exportResult");
  }

  assert.ok(await cdp.evaluate('Boolean(document.querySelector(".react-column-warnings li"))'));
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
  assert.ok(await cdp.evaluate('Boolean(document.querySelector(".react-columns-note"))'));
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
  await click(".react-export-dialog__field-list label:last-child input");
  assert.equal(await checked(), 1);
  assert.equal(await saveDisabled(), false);
  const waitForClose = () => waitFor(
    () => cdp.evaluate(`!document.querySelector('.react-export-dialog')
      && document.activeElement === document.querySelector('.react-table__export-button')`),
    "Export dialog close and focus restoration",
  );

  // Filtering must leave the previous selection intact even when it is offscreen.
  await cdp.evaluate("document.querySelector('.react-export-dialog input[type=search]').focus()");
  await cdp.send("Input.insertText", { text: " object " });
  const fieldList = ".react-export-dialog__field-list";
  await visible(fieldList + " label:only-child");
  assert.equal(await cdp.evaluate("document.querySelector('.react-export-dialog__field-list span').textContent"), "OBJECTID");
  await click(fieldList + " input");
  await cdp.evaluate("window.exportResult = null");
  await click(".react-export-dialog__footer .is-primary");
  await waitForClose();
  await waitFor(() => cdp.evaluate("Boolean(window.exportResult)"), "Filtered CSV export");
  const filtered = await cdp.evaluate("window.exportResult");
  assert.equal(filtered.text.split("\r\n")[0], "feature_id,OBJECTID,id");

  await click(".react-table__export-button");
  await visible(".react-export-dialog[open]");
  await cdp.evaluate("document.querySelector('.react-export-dialog input[type=search]').focus()");
  await cdp.send("Input.insertText", { text: "object" });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitForClose();

  await click(".react-table__export-button");
  await visible(".react-export-dialog[open]");
  assert.equal(await checked(), 0, "Reopening should restore the hidden table selection");
  await click(".react-export-dialog__fields-header button:first-child");
  assert.equal(await checked(), 2);
  await click(".react-export-dialog__fields-header button:last-child");
  assert.equal(await saveDisabled(), true);
  for (const type of ["mousePressed", "mouseReleased"]) {
    await cdp.send("Input.dispatchMouseEvent", { type, x: 3, y: 3, button: "left", clickCount: 1 });
  }
  await waitForClose();
  console.log("CSV, GeoJSON, field selection, Escape, backdrop and focus checks passed.");
}
