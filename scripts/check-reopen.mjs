import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";

export async function checkReopen(cdp, waitFor, fixturePath) {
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
  const chooseFile = async file => {
    const { root } = await cdp.send("DOM.getDocument", { depth: 1 });
    const { nodeId } = await cdp.send("DOM.querySelector", {
      nodeId: root.nodeId, selector: 'input[type="file"]',
    });
    await cdp.send("DOM.setFileInputFiles", { nodeId, files: [file] });
  };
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
  await cdp.evaluate("document.querySelector('.dataset-controls__mode button:first-of-type').click()");
  await waitForSelector(quick);
  await openPicker();
  await cdp.evaluate("document.querySelector('#zip-file').dispatchEvent(new Event('cancel'))");
  await waitForSelector(ready);
  await waitForSelector(quick);

  await openPicker();
  await chooseFile(brokenPath);
  await waitForSelector(".requires-srid");
  assert.ok(await cdp.evaluate("document.querySelector('.react-status').innerText.includes(" +
    JSON.stringify(projection.slice(0, -4)) + ")"));
  await openPicker();
  await chooseFile(fixturePath);
  await waitForSelector(ready);
  await waitForSelector(".dataset-controls__mode button:last-of-type.is-active:not(:disabled)");
  assert.ok(await cdp.evaluate("document.querySelector('.dataset-summary__file').innerText.includes('browser-fixture.zip')"));
  assert.ok(await cdp.evaluate("document.querySelector('.react-app').scrollWidth <= document.querySelector('.react-app').clientWidth"));
  console.log("Reopen, cancel and unreadable PRJ recovery checks passed.");
}
