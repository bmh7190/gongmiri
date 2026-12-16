import { setFileInput, waitFor } from "./browser/cdp.mjs";
import { runBrowserCheck } from "./browser/viewer.mjs";
import { checkDownloadPermission } from "./check-download-permission.mjs";
import { checkExploration } from "./check-exploration.mjs";
import { checkExport } from "./check-export.mjs";
import { checkInvalidZip } from "./check-invalid-zip.mjs";
import { checkReopen } from "./check-reopen.mjs";
import { checkTableScroll } from "./check-table-scroll.mjs";

const options = {
  useActionPopup: process.argv.includes("--popup"),
  useReopen: process.argv.includes("--reopen"),
  useExploration: process.argv.includes("--explore"),
  useExport: process.argv.includes("--export"),
  useShortTable: process.argv.includes("--short-table"),
  useInvalidZip: process.argv.includes("--invalid-zip"),
  useGrantedDownloads: process.argv.includes("--granted-downloads"),
};

await runBrowserCheck(options, async (cdp, fixture) => {
  if (options.useGrantedDownloads) return checkDownloadPermission(cdp);

  await setFileInput(cdp, fixture.fixturePath);
  if (options.useInvalidZip) return checkInvalidZip(cdp, fixture.fixturePath);

  await waitFor(
    () => cdp.evaluate("Boolean(document.querySelector('.react-table__grid'))"),
    "Attribute table render",
  );
  if (options.useExploration) return checkExploration(cdp);
  if (options.useReopen) return checkReopen(cdp, fixture.fixturePath);
  if (options.useExport) return checkExport(cdp);
  return checkTableScroll(cdp, fixture, options);
});
