import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { setFileInput, waitFor } from "./browser/cdp.mjs";

export async function checkInvalidZip(cdp, fixturePath) {
  await waitFor(
    () => cdp.evaluate("Boolean(document.querySelector('.react-invalid-zip-dialog[open]'))"),
    "Invalid ZIP dialog render",
  );
  const invalidDialogState = await cdp.evaluate(`(() => {
    const app = document.querySelector('.react-app');
    const dialog = document.querySelector('.react-invalid-zip-dialog');
    const rect = dialog.getBoundingClientRect();
    return {
      open: dialog.open,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      rootWidth: document.documentElement.scrollWidth,
      appWidth: app.scrollWidth,
      appClientWidth: app.clientWidth,
      dialogWidth: rect.width,
      dialogHeight: rect.height,
      dialogScrollWidth: dialog.scrollWidth,
      dialogClientWidth: dialog.clientWidth,
      requiredFileCount: dialog.querySelectorAll('.react-invalid-zip-dialog__required span').length,
      backgroundIsEmpty: document.querySelector('.react-grid')?.classList.contains('is-empty'),
      statusDisplay: getComputedStyle(document.querySelector('.react-status')).display,
    };
  })()`);
  assert.equal(invalidDialogState.open, true, "Invalid ZIP dialog did not open.");
  assert.equal(invalidDialogState.rootWidth, invalidDialogState.innerWidth, "Root gained horizontal overflow.");
  assert.equal(invalidDialogState.appWidth, invalidDialogState.appClientWidth, "Viewer gained horizontal overflow.");
  assert.equal(
    invalidDialogState.dialogScrollWidth,
    invalidDialogState.dialogClientWidth,
    "Invalid ZIP dialog gained horizontal overflow.",
  );
  assert.ok(invalidDialogState.dialogWidth < invalidDialogState.innerWidth, "Dialog exceeded popup width.");
  assert.ok(invalidDialogState.dialogHeight < invalidDialogState.innerHeight, "Dialog exceeded popup height.");
  assert.equal(invalidDialogState.requiredFileCount, 3, "Required Shapefile components are incomplete.");
  assert.equal(invalidDialogState.backgroundIsEmpty, true, "Invalid ZIP changed the viewer result layout.");
  assert.equal(invalidDialogState.statusDisplay, "none", "Invalid ZIP exposed the empty result section.");

  await cdp.evaluate("document.querySelector('.react-invalid-zip-dialog footer button')?.click()");
  await waitFor(
    () => cdp.evaluate("!document.querySelector('.react-invalid-zip-dialog')"),
    "Invalid ZIP dialog close",
  );
  await waitFor(
    () => cdp.evaluate("document.activeElement === document.querySelector('input[type=\"file\"]')"),
    "File picker focus restoration",
  );
  const closedState = await cdp.evaluate(`(() => ({
    dropZoneVisible: getComputedStyle(document.querySelector('.react-drop-zone')).display !== 'none',
    inputFocused: document.activeElement === document.querySelector('input[type="file"]'),
  }))()`);
  assert.equal(closedState.dropZoneVisible, true, "Drop zone did not return after closing the dialog.");
  assert.equal(closedState.inputFocused, true, "Focus did not return to the file picker.");

  await setFileInput(cdp, fixturePath);
  await waitFor(
    () => cdp.evaluate("Boolean(document.querySelector('.react-invalid-zip-dialog[open]'))"),
    "Invalid ZIP dialog reopen",
  );
  await cdp.evaluate(`(() => {
    window.__gongmiriFileChooserClicks = 0;
    document.querySelector('input[type="file"]')?.addEventListener('click', () => {
      window.__gongmiriFileChooserClicks += 1;
    }, { once: true });
    document.querySelector('.react-invalid-zip-dialog footer .is-primary')?.click();
  })()`);
  await waitFor(
    () => cdp.evaluate("!document.querySelector('.react-invalid-zip-dialog')"),
    "Choose another ZIP action",
  );
  await delay(50);
  assert.equal(
    await cdp.evaluate("window.__gongmiriFileChooserClicks"),
    1,
    "Choose another ZIP did not invoke the file picker.",
  );
  console.log(JSON.stringify({ invalidDialogState, closedState }, null, 2));
  console.log("Invalid ZIP popup regression check passed.");
}
