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
  await change(".react-table__search input", "  fEATURE 01  ");
  await waitRows(10);
  await change(".react-table__search select", "group");
  await waitRows(0);
  await click(".react-table__search button");
  await waitRows(44);
  assert.equal(await cdp.evaluate('document.querySelector("[role=columnheader][aria-sort]").ariaSort'), "ascending");
  console.log("Attribute exploration check passed.");
}
