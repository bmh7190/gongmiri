/// <reference lib="webworker" />

import { indexZip, isCompleteLayer, readBuffer, readText } from "../domain/zip-layers";
import type {
  EncodingOption,
  FeatureCollectionGeometry,
  ParseMode,
  SridCode,
} from "../domain/types";
import { getSridOption, projectionFromPrj } from "../domain/srid";
import { parseShapefileGeometries } from "../domain/parse-shapefile";
import { parseDbfProperties } from "../domain/parse-dbf";
import { prepareParsedDataset, shouldUseQuickMode } from "../domain/prepare-dataset";
import { QUICK_PREVIEW_LIMIT } from "../domain/quick-preview";
import {
  inspectShapefileScale,
  sampleShapefileLayer,
  type ShapefileScale,
} from "../domain/quick-shapefile";
import { logDebug, logWarn } from "../shared/logger";
import type {
  ParseError,
  ParseErrorCode,
  ParseProgressCode,
  ParseProgressMessage,
  ParseRequest,
  ParseSuccess,
} from "../domain/parser-protocol";

class ParserFailure extends Error {
  readonly code: ParseErrorCode;

  constructor(code: ParseErrorCode) {
    super(code);
    this.code = code;
  }
}

type LayerEntry = {
  shp: ArrayBuffer;
  shx: ArrayBuffer;
  dbf: ArrayBuffer;
  prj?: string;
  cpg?: string;
};

type ParseArchiveResult = {
  collection: FeatureCollectionGeometry;
  totalFeatures: number;
  coordinateCount: number;
  mode: ParseMode;
  preSampled: boolean;
  hasScaleMetadata: boolean;
};

self.addEventListener("message", async (event: MessageEvent<ParseRequest>) => {
  const {
    id,
    buffer,
    encoding,
    srid,
    mode,
    fileName,
    fileBytes,
    allowAutoQuick,
  } = event.data;
  logDebug("[worker] parse request", {
    id,
    encoding,
    srid,
    bufferBytes: buffer.byteLength,
  });
  const reportProgress = (
    code: ParseProgressCode,
    percent: number,
    currentLayer?: number,
    totalLayers?: number,
  ) => {
    const response: ParseProgressMessage = {
      id,
      status: "progress",
      code,
      percent: clampPercent(percent),
      currentLayer,
      totalLayers,
    };
    postMessage(response);
  };
  try {
    reportProgress("unzipping", 5);
    const archive = await parseArchive(
      buffer,
      encoding,
      srid,
      mode,
      fileBytes,
      allowAutoQuick,
      reportProgress,
    );
    const collection = archive.collection;
    reportProgress("summarizing", 93);
    const dataset = prepareParsedDataset(collection, fileName, mode, {
      fileBytes,
      allowAutoQuick,
      totalFeatures: archive.hasScaleMetadata ? archive.totalFeatures : undefined,
      coordinateCount: archive.hasScaleMetadata ? archive.coordinateCount : undefined,
      preSampled: archive.preSampled,
      effectiveMode: archive.mode,
    });
    reportProgress("rendering", 98);
    logDebug("[worker] parse success", {
      id,
      featureCount: dataset.collection.features.length,
      totalFeatures: dataset.totalFeatures,
      geometrySample: dataset.collection.features[0]?.geometry?.type ?? "n/a",
    });
    const response: ParseSuccess = {
      id,
      status: "success",
      dataset,
    };
    postMessage(response);
  } catch (error) {
    const code = error instanceof ParserFailure ? error.code : "parseFailed";
    logWarn("[worker] parse failure", { id, code, error });
    const response: ParseError = { id, status: "error", code };
    postMessage(response);
  }
});

const parseArchive = async (
  buffer: ArrayBuffer,
  encoding: EncodingOption,
  srid: SridCode | null,
  requestedMode: ParseMode,
  fileBytes: number,
  allowAutoQuick: boolean,
  reportProgress: (
    code: ParseProgressCode,
    percent: number,
    currentLayer?: number,
    totalLayers?: number,
  ) => void = () => {},
): Promise<ParseArchiveResult> => {
  const layers = await collectEntries(buffer);
  reportProgress("buildingLayers", 12);
  if (!layers.length) {
    throw new ParserFailure("noShpLayer");
  }

  const projOverride = srid ? getSridOption(srid)?.proj4 : undefined;
  const hasMissingPrj = layers.some((layer) => !layer.prj);
  const layerScales = new Map<LayerEntry, ShapefileScale>();
  for (const layer of layers) {
    if (layer.shp && layer.shx) {
      layerScales.set(layer, inspectShapefileScale(layer.shp, layer.shx));
    }
  }
  const hasScaleMetadata = layerScales.size === layers.length;
  const totalFeatures = Array.from(layerScales.values()).reduce(
    (total, scale) => total + scale.records,
    0,
  );
  const coordinateCount = Array.from(layerScales.values()).reduce(
    (total, scale) => total + scale.coordinates,
    0,
  );
  const autoQuick = allowAutoQuick && shouldUseQuickMode({
    fileBytes,
    features: totalFeatures,
    coordinates: coordinateCount,
  });
  const effectiveMode: ParseMode = requestedMode === "quick" || autoQuick
    ? "quick"
    : "full";
  const preSampled = effectiveMode === "quick"
    && hasScaleMetadata
    && totalFeatures > QUICK_PREVIEW_LIMIT;
  logDebug("[worker] layer summary", {
    layerCount: layers.length,
    override: Boolean(projOverride),
    srid,
  });

  const collection: FeatureCollectionGeometry = { type: "FeatureCollection", features: [] };
  let recordOffset = 0;
  const progressBase = 18;
  const progressSpan = 65;
  const perLayer = layers.length ? progressSpan / layers.length : progressSpan;
  for (let index = 0; index < layers.length; index += 1) {
    const layer = layers[index]!;
    const layerStart = progressBase + perLayer * index;
    reportProgress(
      "parsingGeometry",
      layerStart,
      index + 1,
      layers.length,
    );
    const projection = layer.prj ? projectionFromPrj(layer.prj) : undefined;
    const prjText = hasMissingPrj ? projection ?? projOverride : projOverride ?? projection;
    if (!prjText) throw new ParserFailure("parseFailed");
    let selectedIndices: number[] | undefined;
    let shpBuffer = layer.shp;
    let dbfBuffer: ArrayBuffer | undefined = layer.dbf;
    if (preSampled && layer.shx) {
      const scale = layerScales.get(layer);
      const target = scale && totalFeatures > 0
        ? Math.max(1, Math.floor(QUICK_PREVIEW_LIMIT * scale.records / totalFeatures))
        : QUICK_PREVIEW_LIMIT;
      const sampled = sampleShapefileLayer(
        shpBuffer,
        layer.shx,
        dbfBuffer,
        target,
      );
      selectedIndices = sampled.selectedIndices;
      shpBuffer = sampled.shp;
      dbfBuffer = sampled.dbf;
    }
    reportProgress("reprojecting", layerStart + perLayer * 0.15, index + 1, layers.length);
    const geometries = parseShapefileGeometries(shpBuffer, prjText);
    if (!dbfBuffer) throw new ParserFailure("parseFailed");
    reportProgress("parsingAttributes", layerStart + perLayer * 0.55, index + 1, layers.length);
    const properties = parseDbfProperties(dbfBuffer, layer.cpg, encoding);
    const records = layerScales.get(layer)!.records;
    if (geometries.length !== (selectedIndices?.length ?? records) || properties.length !== geometries.length) {
      throw new ParserFailure("parseFailed");
    }
    // A 1-based ordinal fits the vector tile ID and remains stable after SHX sampling.
    geometries.forEach((geometry, row) => {
      collection.features.push({
        type: "Feature",
        id: recordOffset + (selectedIndices?.[row] ?? row) + 1,
        geometry,
        properties: properties?.[row] ?? {},
      });
    });
    recordOffset += records;
    reportProgress(
      "layerComplete",
      progressBase + perLayer * (index + 1),
      index + 1,
      layers.length,
    );
  }

  reportProgress("normalizing", 88);
  return {
    collection,
    totalFeatures,
    coordinateCount,
    mode: effectiveMode,
    preSampled,
    hasScaleMetadata,
  };
};

async function collectEntries(buffer: ArrayBuffer): Promise<LayerEntry[]> {
  const layers: LayerEntry[] = [];
  for (const entry of indexZip(buffer).filter(isCompleteLayer)) {
    layers.push({
      shp: await readBuffer(entry.shp),
      shx: await readBuffer(entry.shx),
      dbf: await readBuffer(entry.dbf),
      prj: await readText(entry.prj),
      cpg: await readText(entry.cpg),
    });
  }
  return layers;
}

const clampPercent = (value: number): number =>
  Math.min(99, Math.max(1, Math.round(value)));

