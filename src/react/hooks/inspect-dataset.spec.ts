import { expect, it } from "vitest";
import JSZip from "jszip";
import shpwrite from "@mapbox/shp-write";
import { collection } from "../../domain/test-fixtures";
import { inspectDataset } from "./inspect-dataset";

it("prepares a reusable source with automatic defaults", async () => {
  const zip = await shpwrite.zip(collection(2), { outputType: "uint8array" });
  const file = new File([zip.slice().buffer], "places.zip");
  const result = await inspectDataset(file, new AbortController().signal);
  expect(result).toMatchObject({
    kind: "valid",
    inspection: { hasValidLayer: true },
    input: { fileName: file.name, fileBytes: file.size, srid: null, encoding: "auto", mode: "full", allowAutoQuick: true },
  });
});

it("reports incomplete layers without a retryable source", async () => {
  const bytes = await new JSZip().file("only.shp", "no sidecars").generateAsync({ type: "uint8array" });
  const result = await inspectDataset(new File([bytes.slice().buffer], "partial.zip"), new AbortController().signal);
  expect(result).toMatchObject({ kind: "invalid", issue: { fileName: "partial.zip", layers: [{ name: "only" }] } });
});

it("drops a cancelled read before trying to inspect its bytes", async () => {
  const controller = new AbortController();
  const job = inspectDataset(new File(["not a zip"], "slow.zip"), controller.signal);
  controller.abort();
  await expect(job).rejects.toMatchObject({ name: "AbortError" });
});
