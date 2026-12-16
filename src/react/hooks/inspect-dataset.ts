import type { InvalidZipIssue, ZipInspection } from "../../domain/types";
import type { ParseInput } from "../../domain/parser-protocol";

type InspectionResult =
  | { kind: "invalid"; issue: InvalidZipIssue }
  | { kind: "valid"; input: ParseInput; inspection: ZipInspection };

export async function inspectDataset(file: File, signal: AbortSignal): Promise<InspectionResult> {
  const [buffer, { inspectZipEntries }] = await Promise.all([
    file.arrayBuffer(), import("../../domain/inspect-zip"),
  ]);
  signal.throwIfAborted();
  const inspection = await inspectZipEntries(buffer);
  signal.throwIfAborted();
  if (!inspection.hasValidLayer) {
    return { kind: "invalid", issue: { fileName: file.name, layers: inspection.layers } };
  }
  return {
    kind: "valid",
    inspection,
    input: {
      buffer, fileName: file.name, fileBytes: file.size,
      encoding: "auto", srid: null, mode: "full", allowAutoQuick: true,
    },
  };
}
