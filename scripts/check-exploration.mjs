import assert from "node:assert/strict";
import { waitFor } from "./browser/cdp.mjs";

export async function checkExploration(cdp) {
  const click = selector => cdp.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  function change(selector, value) {
    return cdp.evaluate(`(() => {
      const control = document.querySelector(${JSON.stringify(selector)});
      const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), "value");
      descriptor.set.call(control, ${JSON.stringify(value)});
      control.dispatchEvent(new Event(control.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
    })()`);
  }
  const waitRows = count => waitFor(() => cdp.evaluate(`
    document.querySelector(".react-table__tools output").getAttribute("aria-busy") === "false" &&
    document.querySelector(".react-table__grid").getAttribute("aria-rowcount") === "${count + 1}"
  `), `Filtered grid with ${count} rows`);

  await click('[role="columnheader"][aria-colindex="2"]');
  await click('[role="row"][aria-rowindex="3"] [role="gridcell"]');
  await change(".react-table__search input", "  fEATURE 01  ");
  await waitRows(10);
  await waitFor(() => cdp.evaluate('Boolean(document.querySelector(".react-map__reset"))'), "Map filters");
  const mapCounts = await cdp.evaluate('document.querySelector(".react-map__header [role=status]").textContent.match(/[0-9]+/g).map(Number)');
  assert.deepEqual(mapCounts.sort((a, b) => a - b), [10, 44]);
  assert.ok(await cdp.evaluate('document.querySelector(".rdg-row.is-selected").textContent.includes("Feature 010")'));
  await change(".react-table__search select", "group");
  await waitRows(0);
  assert.ok(await cdp.evaluate('Boolean(document.querySelector(".react-map__empty"))'));
  assert.equal(await cdp.evaluate('document.querySelectorAll(".rdg-row.is-selected").length'), 0);
  await click(".react-map__reset");
  await waitRows(44);
  assert.equal(await cdp.evaluate('document.querySelector("[role=columnheader][aria-sort]").ariaSort'), "ascending");
  assert.ok(await cdp.evaluate('document.querySelector(".rdg-row.is-selected").textContent.includes("Feature 002")'));
  await click(".react-table__filters summary");
  await change(".react-table__conditions select", "score");
  await change('input[name="min"]', "30");
  await change('input[name="max"]', "36");
  await waitRows(3);
  await change(".react-table__search input", "Feature 012");
  await waitRows(1);
  await change(".react-table__search input", "");
  await change('input[name="min"]', "37");
  await waitRows(0);
  assert.ok(await cdp.evaluate('document.querySelector("#range-error").textContent'));
  await change(".react-table__conditions label:nth-child(2) select", "empty");
  await waitRows(0);
  await change(".react-table__conditions label:nth-child(2) select", "filled");
  await waitRows(44);
  await click(".react-table__search button");
  await waitRows(44);
  console.log("Attribute exploration check passed.");
}
