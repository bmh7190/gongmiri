import { indexZip, isCompleteLayer, readBuffer, readText } from "./zip-layers";
import { getSridOption, projectionFromPrj, usablePrj } from "./srid";
import { visitGeometry } from "./feature-collection";
import { parseShapefileGeometries } from "./parse-shapefile";
import { parseDbfProperties, readDbfHeader } from "./parse-dbf";
import { prepareParsedDataset, shouldUseQuickMode } from "./prepare-dataset";
import { QUICK_PREVIEW_LIMIT } from "./quick-preview";
import { allocateSamples, inspectShapefileScale, sampleShapefileLayer } from "./quick-shapefile";
import { ParserFailure, type ParseInput, type ParseProgress } from "./parser-protocol";
import type { FeatureCollectionGeometry, ParsedDataset } from "./types";

async function readLayers(buffer: ArrayBuffer) {
  const layers = [];
  for (const entry of indexZip(buffer).filter(isCompleteLayer)) {
    const shp = await readBuffer(entry.shp);
    const shx = await readBuffer(entry.shx);
    const dbf = await readBuffer(entry.dbf);
    const scale = inspectShapefileScale(shp, shx, entry.path);
    if (readDbfHeader(dbf).records !== scale.records) {
      throw new ParserFailure("parseFailed");
    }
    layers.push({
      shp, shx, dbf, scale,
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
  const totalFeatures = layers.reduce((sum, layer) => sum + layer.scale.records, 0);
  const coordinateCount = layers.reduce((sum, layer) => sum + layer.scale.coordinates, 0);
  const autoQuick = input.allowAutoQuick && shouldUseQuickMode({
    fileBytes: input.fileBytes, features: totalFeatures, coordinates: coordinateCount,
  });
  const mode = autoQuick ? "quick" : input.mode;
  const preSampled = mode === "quick" && totalFeatures > QUICK_PREVIEW_LIMIT;
  const targets = preSampled
    ? allocateSamples(layers.map((layer) => layer.scale.records), QUICK_PREVIEW_LIMIT)
    : null;
  const manual = input.srid ? getSridOption(input.srid)?.proj4 : undefined;
  const hasMissingPrj = layers.some((layer) => !layer.prj);
  const collection: FeatureCollectionGeometry = { type: "FeatureCollection", features: [] };

  let recordOffset = 0;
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

    const { records } = layer.scale;
    const target = targets?.[index] ?? records;
    if (!target) {
      recordOffset += records;
      step("layerComplete", 1);
      continue;
    }
    const sample = target < records
      ? sampleShapefileLayer(layer.shp, layer.shx, layer.dbf, target)
      : undefined;
    step("reprojecting", 0.15);
    const geometries = parseShapefileGeometries(sample?.shp ?? layer.shp, projection);
    step("parsingAttributes", 0.55);
    const rows = parseDbfProperties(sample?.dbf ?? layer.dbf, layer.cpg, input.encoding);
    if (geometries.length !== (sample?.selectedIndices.length ?? records) || rows.length !== geometries.length) {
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
        id: recordOffset + (sample?.selectedIndices[row] ?? row) + 1,
        geometry,
        properties: rows[row] ?? {},
      });
    });
    recordOffset += records;
    step("layerComplete", 1);
  }

  report({ code: "summarizing", percent: 93 });
  const dataset = prepareParsedDataset(collection, input.fileName, mode, {
    totalFeatures, coordinateCount, preSampled,
  });
  report({ code: "rendering", percent: 98 });
  return dataset;
}
