import assert from "node:assert/strict";
import { waitFor } from "./browser/cdp.mjs";

export async function checkDownloadPermission(cdp) {
  await waitFor(
    () => cdp.evaluate("Boolean(document.querySelector('.react-download-detection-toggle'))"),
    "Granted download permission state",
  );
  const permissionState = await cdp.evaluate(`(async () => ({
    hasPermission: await chrome.permissions.contains({ permissions: ['downloads'] }),
    promptVisible: Boolean(document.querySelector('.react-download-detection')),
    toggleVisible: Boolean(document.querySelector('.react-download-detection-toggle')),
    badgeText: await chrome.action.getBadgeText({}),
    legacyFlag: (await chrome.storage.local.get('gongmiri.downloadDetectionEnabled'))
      ['gongmiri.downloadDetectionEnabled'] ?? null,
  }))()`);
  assert.equal(permissionState.hasPermission, true, "Downloads permission was not available.");
  assert.equal(permissionState.promptVisible, false, "Onboarding prompt returned for a granted permission.");
  assert.equal(permissionState.toggleVisible, true, "Compact download toggle was not rendered.");
  assert.equal(permissionState.badgeText, "", "Opening the viewer did not acknowledge the ZIP badge.");
  assert.equal(permissionState.legacyFlag, null, "Permission state unexpectedly depends on a legacy flag.");

  await cdp.evaluate(`chrome.action.setBadgeText({ text: "ZIP" })`);
  await cdp.send("Page.reload");
  await waitFor(
    () => cdp.evaluate(`document.readyState === 'complete'
      && Boolean(document.querySelector('.react-download-detection-toggle'))`),
    "Granted permission state after popup reload",
  );
  const reloadedState = await cdp.evaluate(`(async () => ({
    promptVisible: Boolean(document.querySelector('.react-download-detection')),
    toggleVisible: Boolean(document.querySelector('.react-download-detection-toggle')),
    badgeText: await chrome.action.getBadgeText({}),
  }))()`);
  assert.equal(reloadedState.promptVisible, false, "Onboarding prompt returned after popup reload.");
  assert.equal(reloadedState.toggleVisible, true, "Compact toggle disappeared after popup reload.");
  assert.equal(reloadedState.badgeText, "", "Popup reload did not clear the acknowledged badge.");
  console.log(JSON.stringify({ permissionState, reloadedState }, null, 2));
  console.log("Persistent download permission regression check passed.");
}
