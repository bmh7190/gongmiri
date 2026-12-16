import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { setFileInput, waitFor } from "./browser/cdp.mjs";

export async function checkReopen(cdp, fixturePath) {
  const zip = await JSZip.loadAsync(await readFile(fixturePath));
  const projection = Object.keys(zip.files).find(name => name.endsWith(".prj"));
  assert.ok(projection);
  const brokenPath = path.join(path.dirname(fixturePath), "unreadable-prj.zip");
  zip.file(projection, "broken projection");
  await writeFile(brokenPath, await zip.generateAsync({ type: "nodebuffer" }));

  const waitForSelector = selector => waitFor(
    () => cdp.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`),
    selector,
  );
  const openPicker = async () => {
    await waitForSelector(".react-open-zip");
    // Observe the input activation without opening the OS picker on CI.
    const requested = await cdp.evaluate(`(() => {
      let clicked = false;
      const input = document.querySelector('#zip-file');
      input.addEventListener('click', e => {
        clicked = true;
        e.preventDefault();
      }, {once:true});
      document.querySelector('.react-open-zip').click();
      return clicked;
    })()`);
    assert.equal(requested, true);
  };
  const ready = ".react-table__grid";
  const quick = ".dataset-controls__mode button:first-of-type.is-active:not(:disabled)";
  const full = ".dataset-controls__mode button:last-of-type.is-active:not(:disabled)";
  const click = selector => cdp.evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const tableState = () => cdp.evaluate(`(() => {
    const items = [...document.querySelectorAll('.react-table__column-option')];
    const name = item => item.querySelector('label span').textContent;
    const sorted = document.querySelector('[role="columnheader"][aria-sort]');
    return {
      hidden: items.filter(item => !item.querySelector('input').checked).map(name),
      pinned: items.filter(item => item.querySelector('.react-table__pin-actions .is-active')).map(name),
      sort: sorted?.getAttribute('aria-sort') ?? null,
    };
  })()`);
  const initial = await tableState();
  const secondRow = '.react-table__grid [role="row"][aria-rowindex="3"]';
  await waitForSelector(secondRow + ' [role="gridcell"]');
  await click(secondRow + ' [role="gridcell"]');
  await waitForSelector(secondRow + '.is-selected');
  await waitForSelector('[role="columnheader"][aria-colindex="2"]');
  await click('[role="columnheader"][aria-colindex="2"]');
  await waitForSelector('[role="columnheader"][aria-sort="ascending"]');
  await click(".react-table__column-manager summary");
  await click(".react-table__column-option:nth-child(2) input");
  await click(".react-table__column-option:nth-child(3) .react-table__pin-actions button:first-child");
  await click(".react-table__column-manager summary");
  const changed = await tableState();
  assert.deepEqual(changed, { hidden: ["group"], pinned: ["score"], sort: "ascending" });
  await click(".dataset-controls__mode button:first-of-type");
  await waitForSelector(quick);
  await waitForSelector(ready);
  assert.deepEqual(await tableState(), changed, "Quick should retain table preferences");
  await waitForSelector(secondRow + '.is-selected');
  await click(".react-table__export-button");
  await waitForSelector(".react-export-dialog[open]");
  const selected = await cdp.evaluate(`[...document.querySelectorAll('.react-export-dialog__field-list input:checked')]
    .map(input => input.nextElementSibling.textContent)`);
  assert.equal(selected[0], "score");
  assert.ok(!selected.includes("group"));
  await click(".react-export-dialog__close");
  await openPicker();
  await cdp.evaluate("document.querySelector('#zip-file').dispatchEvent(new Event('cancel'))");
  await waitForSelector(ready);
  await waitForSelector(quick);
  assert.deepEqual(await tableState(), changed, "Cancel should retain table preferences");

  await click(".dataset-controls__mode button:last-of-type");
  await waitForSelector(full);
  await waitForSelector(ready);
  assert.deepEqual(await tableState(), changed, "Full should retain table preferences");
  await waitForSelector(secondRow + '.is-selected');

  for (const [index, value] of [[0, "utf-8"], [1, "4326"]]) {
    await cdp.evaluate(`(() => {
      const control = document.querySelectorAll(".dataset-controls select")[${index}];
      control.value = ${JSON.stringify(value)};
      control.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    await waitForSelector(full);
    await waitForSelector(ready);
    assert.equal(await cdp.evaluate(`document.querySelectorAll(".dataset-controls select")[${index}].value`), value);
    assert.deepEqual(await tableState(), changed, "Settings should retain table preferences");
  }

  await openPicker();
  await setFileInput(cdp, brokenPath);
  await waitForSelector(".requires-srid");
  assert.ok(await cdp.evaluate("document.querySelector('.react-status').innerText.includes(" +
    JSON.stringify(projection.slice(0, -4)) + ")"));
  await openPicker();
  await setFileInput(cdp, fixturePath);
  await waitForSelector(ready);
  await waitForSelector(full);
  assert.ok(await cdp.evaluate("document.querySelector('.dataset-summary__file').innerText.includes('browser-fixture.zip')"));
  assert.ok(await cdp.evaluate("document.querySelector('.react-app').scrollWidth <= document.querySelector('.react-app').clientWidth"));
  assert.deepEqual(await tableState(), initial, "Reopening a ZIP should reset table preferences");
  await waitForSelector('.react-table__grid [role="row"][aria-rowindex="2"].is-selected');

  // Hold the next read so cancellation happens before inspection can produce a retryable source.
  await cdp.evaluate(`(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      File.prototype.arrayBuffer = read;
      return new Promise(resolve => { window.resumeRead = () => resolve(read.call(this)); });
    };
  })()`);
  await setFileInput(cdp, fixturePath);
  await waitForSelector(".react-progress__actions button");
  await click(".react-progress__actions button");
  await waitForSelector(".react-error");
  const message = await cdp.evaluate("document.querySelector('.react-error').innerText");
  assert.match(message, /파일 읽기|file reading/i);
  assert.doesNotMatch(message, /다시 시도|retry/i);
  assert.equal(await cdp.evaluate("Boolean(document.querySelector('.react-error button'))"), false);
  await cdp.evaluate("window.resumeRead()");
  await setFileInput(cdp, fixturePath);
  await waitForSelector(ready);
  console.log("Table preferences, reopen, cancel and unreadable PRJ recovery checks passed.");
}
