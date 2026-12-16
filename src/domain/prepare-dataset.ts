import type { ParseInput } from "./parser-protocol";

export const QUICK_PREVIEW_LIMIT = 25_000;

export const AUTO_QUICK_THRESHOLDS = {
  fileBytes: 100 * 1024 * 1024,
  features: 100_000,
  coordinates: 500_000,
} as const;

type DatasetScale = {
  fileBytes: number;
  features: number;
  coordinates: number;
};

export const shouldUseQuickMode = (scale: DatasetScale): boolean =>
  scale.fileBytes >= AUTO_QUICK_THRESHOLDS.fileBytes
  || scale.features >= AUTO_QUICK_THRESHOLDS.features
  || scale.coordinates >= AUTO_QUICK_THRESHOLDS.coordinates;

// Apportion the shared preview budget, reserving one row per non-empty layer when possible.
export function allocateSamples(counts: number[], limit: number): number[] {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (total <= limit) return counts;
  const active = counts.filter((count) => count > 0).length;
  const minimum = active <= limit ? 1 : 0;
  const remaining = limit - minimum * active;
  const population = total - minimum * active;
  let seen = 0;
  let assigned = 0;
  return counts.map((count) => {
    if (!count) return 0;
    seen += count - minimum;
    const cumulative = Math.floor(seen * remaining / population);
    const share = minimum + cumulative - assigned;
    assigned = cumulative;
    return share;
  });
}

type LayerScale = {
  activeRecordCount: number;
  activeCoordinateCount: number;
};

// This is the only mode and sample decision. The parser keeps original record IDs.
export function planDataset(
  layers: LayerScale[],
  { mode: requested, allowAutoQuick, fileBytes }: Pick<ParseInput, "mode" | "allowAutoQuick" | "fileBytes">,
) {
  const counts = layers.map(layer => layer.activeRecordCount);
  const totalFeatures = counts.reduce((sum, count) => sum + count, 0);
  const coordinateCount = layers.reduce((sum, layer) => sum + layer.activeCoordinateCount, 0);
  const scale = { fileBytes, features: totalFeatures, coordinates: coordinateCount };
  const mode = allowAutoQuick && shouldUseQuickMode(scale) ? "quick" : requested;
  const targetRecordCounts = mode === "quick" ? allocateSamples(counts, QUICK_PREVIEW_LIMIT) : counts;
  return { mode, totalFeatures, coordinateCount, targetRecordCounts };
}
