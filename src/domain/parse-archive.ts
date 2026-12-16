import { indexZip, isCompleteLayer, readBuffer, readText } from "./zip-layers";
import { getSridOption, projectionFromPrj } from "./srid";
import { usablePrj } from "./prj";
import { visitGeometry } from "./feature-collection";
import { parseShapefileGeometries } from "./parse-shapefile";
import { indexDbf, parseDbfProperties } from "./parse-dbf";
import { planDataset } from "./prepare-dataset";
import { summarizeCollection } from "./summarize-collection";
import { inspectShapefileScale, sampleShapefileLayer } from "./quick-shapefile";
import { ParserFailure, type ParseInput, type ParseProgress } from "./parser-protocol";
import type { FeatureCollectionGeometry, ParsedDataset } from "./types";

async function readLayers(buffer: ArrayBuffer) {
  const layers = [];
  const entries = await indexZip(buffer);
  for (const entry of entries.filter(isCompleteLayer)) {
    const shp = await readBuffer(entry.shp);
    const shx = await readBuffer(entry.shx);
    const dbf = indexDbf(await readBuffer(entry.dbf));
    const scale = inspectShapefileScale(shp, shx, entry.path, dbf.isDeleted);
    if (dbf.physicalRecordCount !== scale.physicalRecordCount) {
      throw new ParserFailure("parseFailed");
    }
    layers.push({
      shp, shx, dbf,
      scale: {
        activeRecordCount: dbf.activeRecordCount,
        activeCoordinateCount: scale.activeCoordinateCount,
      },
      path: entry.path,
      prj: usablePrj(await readText(entry.prj)),
      cpg: await readText(entry.cpg),
    });
  }
  if (!layers.length) throw new ParserFailure("noShpLayer");
  return layers;
}

export async function parseArchive(
  input: ParseInput,
  report: (progress: ParseProgress) => void = () => {},
): Promise<ParsedDataset> {
  report({ code: "unzipping", percent: 5 });
  const layers = await readLayers(input.buffer);
  report({ code: "buildingLayers", percent: 12 });
  const { targetRecordCounts, ...metadata } = planDataset(layers.map(layer => layer.scale), input);
  const manual = input.srid ? getSridOption(input.srid)?.proj4 : undefined;
  const hasMissingPrj = layers.some((layer) => !layer.prj);
  const collection: FeatureCollectionGeometry = { type: "FeatureCollection", features: [] };

  let physicalRecordOffset = 0;
  for (const [index, layer] of layers.entries()) {
    const step = (code: ParseProgress["code"], fraction: number) => report({
      code, currentLayer: index + 1, totalLayers: layers.length,
      percent: Math.round(18 + 65 * (index + fraction) / layers.length),
    });

    step("parsingGeometry", 0);
    // With a partial set of PRJs, the selection only supplies the missing projections.
    const fileProjection = layer.prj && projectionFromPrj(layer.prj);
    const projection = hasMissingPrj ? fileProjection ?? manual : manual ?? fileProjection;
    if (!projection) throw new ParserFailure("invalidCoordinates", layer.path);

    // IDs span physical rows, even when the entire layer was marked deleted.
    const { physicalRecordCount, activeIndices } = layer.dbf;
    const firstFeatureId = physicalRecordOffset + 1;
    physicalRecordOffset += physicalRecordCount;

    const targetRecordCount = targetRecordCounts[index];
    if (!targetRecordCount) {
      step("layerComplete", 1);
      continue;
    }
    const sample = targetRecordCount < physicalRecordCount
      ? sampleShapefileLayer(layer.shp, layer.shx, targetRecordCount, activeIndices)
      : undefined;
    step("reprojecting", 0.15);
    const geometries = parseShapefileGeometries(sample?.shp ?? layer.shp, projection);
    step("parsingAttributes", 0.55);
    const rows = parseDbfProperties(layer.dbf, layer.cpg, input.encoding, sample?.selectedIndices);
    if (geometries.length !== targetRecordCount || rows.length !== targetRecordCount) {
      throw new ParserFailure("parseFailed");
    }

    function checkCoordinates([lon, lat]: number[]) {
      if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) {
        throw new ParserFailure("invalidCoordinates", layer.path);
      }
    }

    // Vector tiles require numeric IDs. Preserve original row offsets across Quick and Full.
    geometries.forEach((geometry, row) => {
      if (geometry) visitGeometry(geometry, checkCoordinates);
      collection.features.push({
        type: "Feature",
        id: firstFeatureId + (sample?.selectedIndices[row] ?? row),
        geometry,
        properties: rows[row] ?? {},
      });
    });
    step("layerComplete", 1);
  }

  report({ code: "summarizing", percent: 93 });
  const result = summarizeCollection(collection, input.fileName);
  report({ code: "rendering", percent: 98 });
  return { ...metadata, collection, result, displayedFeatures: collection.features.length };
}
