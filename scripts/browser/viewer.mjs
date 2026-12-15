import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { connectPage, waitFor, waitForTarget } from "./cdp.mjs";
import { withChrome } from "./chrome.mjs";
import { prepareFixture } from "./fixtures.mjs";

async function openPopup(cdp, useGrantedDownloads) {
  if (useGrantedDownloads) {
    await cdp.evaluate(`chrome.action.setBadgeText({ text: "ZIP" })`);
  }
  const openPopupResult = await cdp.evaluate(`chrome.action.openPopup()
    .then(() => ({ ok: true }))
    .catch((error) => ({ ok: false, message: error?.message ?? String(error) }))`);
  assert.equal(
    openPopupResult.ok,
    true,
    `Chrome action popup could not be opened: ${openPopupResult.message ?? "unknown error"}`,
  );
}

async function withViewer(debuggerUrl, fixture, { useActionPopup, useGrantedDownloads }, check) {
  const { viewerUrl } = fixture;
  await delay(1_000);
  const tab = await waitForTarget(debuggerUrl, target => target.url === viewerUrl, "Extension viewer target");
  let cdp = await connectPage(tab);
  try {
    await cdp.send("Page.navigate", { url: viewerUrl });
    await waitFor(
      () => cdp.evaluate(
        `location.href === ${JSON.stringify(viewerUrl)}
          && document.readyState === 'complete'
          && Boolean(document.querySelector('input[type="file"]'))`,
      ),
      "Viewer page load",
    );

    if (useActionPopup) {
      await openPopup(cdp, useGrantedDownloads);
      const popup = await waitForTarget(
        debuggerUrl,
        ({ id, type, url }) => id !== tab.id && type === "page" && url === viewerUrl,
        "Extension action popup target",
      );
      cdp.close();
      cdp = await connectPage(popup);
      await waitFor(
        () => cdp.evaluate(
          `document.readyState === 'complete'
            && Boolean(document.querySelector('input[type="file"]'))`,
        ),
        "Action popup page load",
      );
    }
    return await check(cdp, fixture);
  } finally {
    cdp.close();
  }
}

export async function runBrowserCheck(options, check) {
  const temporaryDir = await mkdtemp(path.join(tmpdir(), "gongmiri-column-resize-"));
  try {
    const fixture = await prepareFixture(temporaryDir, options);
    return await withChrome(fixture, debuggerUrl =>
      withViewer(debuggerUrl, fixture, options, check),
    );
  } finally {
    await rm(temporaryDir, {
      recursive: true,
      force: true,
      maxRetries: 8,
      retryDelay: 150,
    });
  }
}
