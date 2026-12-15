import { mkdir, writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import path from "node:path";
import { fileURLToPath } from "node:url";
import shpwrite from "@mapbox/shp-write";
import { createServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_DIR = path.resolve(__dirname, "../sample-data");
const SCENARIOS = {
  "points-50k": { featureCount: 50_000, geometry: "point" },
  "points-100k": { featureCount: 100_000, geometry: "point" },
  "polygons-500k-coords": { featureCount: 10_000, geometry: "polygon" },
};
const scenarioName = process.argv
  .find((argument) => argument.startsWith("--scenario="))
  ?.slice("--scenario=".length) ?? "points-50k";
const scenario = SCENARIOS[scenarioName];
if (!scenario) {
  throw new Error(`알 수 없는 시나리오: ${scenarioName}. 지원: ${Object.keys(SCENARIOS).join(", ")}`);
}
const KEEP_OUTPUT = process.argv.includes("--keep");
const QUICK = process.argv.includes("--quick");
const OUTPUT_NAME = `benchmark-${scenarioName}.zip`;
const FEATURE_COUNT = scenario.featureCount;
const STRING_VALUE = "gongmiri-benchmark-".padEnd(220, "x");

const perf = {
  mark(name) {
    return performance.mark(name);
  },
  measure(name, start, end) {
    return performance.measure(name, start, end);
  },
};

const createFeature = (index) => {
  // Leave room for the polygon radius on both sides of the antimeridian.
  const lon = -179 + ((index * 0.01) % 358);
  const lat = -85 + ((index * 0.005) % 170);
  if (scenario.geometry === "polygon") {
    const radius = 0.003;
    const segments = 50;
    const ring = Array.from({ length: segments + 1 }, (_, vertex) => {
      const angle = (Math.PI * 2 * (vertex % segments)) / segments;
      return [lon + Math.cos(angle) * radius, lat + Math.sin(angle) * radius];
    });
    return {
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [ring] },
      properties: { id: index, name: `polygon-${index}` },
    };
  }
  return {
    type: "Feature",
    geometry: {
      type: "Point",
      coordinates: [lon, lat],
    },
    properties: {
      id: index,
      name: `feature-${index}`,
      attr_a: `${STRING_VALUE}${index}`,
      attr_b: `${STRING_VALUE.split("").reverse().join("")}${index}`,
      attr_c: `${STRING_VALUE.replace(/x/g, "y")}${index}`,
      attr_d: `${STRING_VALUE.replace(/g/g, "G")}${index}`,
      attr_e: `${STRING_VALUE.replace(/i/g, "I")}${index}`,
    },
  };
};

const buildGeoJSON = () => ({
  type: "FeatureCollection",
  features: Array.from({ length: FEATURE_COUNT }, (_, idx) => createFeature(idx)),
});

// Load the same TypeScript entry point as the extension without opening a dev server.
async function loadParser() {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    return await vite.ssrLoadModule("/src/domain/parse-archive.ts");
  } finally {
    await vite.close();
  }
}

const runBenchmark = async () => {
  console.log(`[gongmiri] ${scenarioName}: ${FEATURE_COUNT.toLocaleString()}개 피처 GeoJSON 생성 중...`);
  perf.mark("geojson:start");
  const geojson = buildGeoJSON();
  perf.mark("geojson:end");
  const geojsonTime = perf.measure("geojson:duration", "geojson:start", "geojson:end");

  console.log(`[gongmiri] Shapefile ZIP 내보내는 중...`);
  perf.mark("zip:start");
  const buffer = await shpwrite.zip(geojson, { outputType: "uint8array" });
  perf.mark("zip:end");
  const zipTime = perf.measure("zip:duration", "zip:start", "zip:end");

  console.log("ZIP 용량", (buffer.length / (1024 * 1024)).toFixed(1), "MB");
  if (KEEP_OUTPUT) {
    await mkdir(OUTPUT_DIR, { recursive: true });
    await writeFile(path.join(OUTPUT_DIR, OUTPUT_NAME), buffer);
  }

  const { parseArchive } = await loadParser();
  const input = {
    fileName: OUTPUT_NAME,
    buffer: Uint8Array.from(buffer).buffer,
    fileBytes: buffer.byteLength,
    encoding: "auto",
    srid: null,
    mode: QUICK ? "quick" : "full",
    allowAutoQuick: false,
  };
  perf.mark("parse:start");
  const parsed = await parseArchive(input);
  perf.mark("parse:end");
  const parseTime = perf.measure("parse:duration", "parse:start", "parse:end");
  const featureCount = parsed.displayedFeatures;
  if (parsed.totalFeatures !== FEATURE_COUNT || featureCount !== (QUICK ? Math.min(25000, FEATURE_COUNT) : FEATURE_COUNT)) {
    throw new Error("원본 또는 표시된 피처 수가 시나리오와 다릅니다.");
  }

  console.log("------ 결과 ------");
  console.log(`GeoJSON 생성 시간: ${geojsonTime.duration.toFixed(2)} ms`);
  console.log(`ZIP 생성 시간: ${zipTime.duration.toFixed(2)} ms`);
  console.log(`파싱 및 통계 계산 시간: ${parseTime.duration.toFixed(2)} ms`);
  console.log(`파싱된 피처 개수: ${featureCount.toLocaleString()}`);
  console.log(`원본 피처/좌표: ${parsed.totalFeatures.toLocaleString()} / ${parsed.coordinateCount.toLocaleString()}`);
  console.log("처리 모드", parsed.mode);
};

runBenchmark().catch((error) => {
  console.error("[gongmiri] 벤치마크 실패", error);
  process.exitCode = 1;
});
