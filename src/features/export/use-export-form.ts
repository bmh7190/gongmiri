import { useReducer, useState } from "react";
import type { ExportFormat } from "../../domain/export-protocol";
import type { ExportProjection } from "../../domain/srid";
import type { FeatureCollectionGeometry, FeatureGeometry, ParseMode } from "../../domain/types";
import { downloadExport, exportFileName } from "./download-export";
import { buildExportPayload, type CoordinateTarget } from "./export-request";
import { initialSelection, updateSelection } from "./field-selection";
import { exportRows, type ExportScope } from "./export-scope";
import { useExportWorker } from "./use-export-worker";

export type ExportFormOptions = {
  collection: FeatureCollectionGeometry;
  filtered?: FeatureCollectionGeometry;
  checked?: FeatureGeometry[];
  fileName: string;
  parseMode: ParseMode;
  sourceProjection: ExportProjection;
  defaultFields: string[];
  allFields: string[];
  onClose: () => void;
  initialFormat?: ExportFormat;
};

export function useExportForm({
  collection, filtered, checked, fileName, parseMode, sourceProjection,
  defaultFields, allFields, onClose, initialFormat = "csv",
}: ExportFormOptions) {
  const { exportData, isExporting, cancelExport } = useExportWorker();
  const [format, setFormat] = useState<ExportFormat>(initialFormat);
  const [coordinateTarget, setCoordinateTarget] = useState<CoordinateTarget>("wgs84");
  const [exportError, setExportError] = useState(false);
  const [fields, dispatch] = useReducer(updateSelection, { allFields, defaultFields }, initialSelection);
  const [scope, setScope] = useState<ExportScope>(checked ? "selected" : filtered ? "filtered" : "all");
  const output = exportRows(scope, collection, filtered, checked ?? []);
  const rowCount = output.features.length;
  const outputFileName = exportFileName(fileName, parseMode, format, scope);
  const canSave = !isExporting && rowCount > 0 && fields.selected.length > 0;

  function changeScope(next: ExportScope) {
    setScope(next);
    setExportError(false);
  }

  function changeFormat(next: ExportFormat) {
    setFormat(next);
    setExportError(false);
  }

  function requestClose() {
    cancelExport();
    onClose();
  }

  async function saveExport() {
    if (!canSave) return;
    setExportError(false);
    try {
      const payload = buildExportPayload({
        format, collection: output, fields: fields.selected, coordinateTarget,
        sourceProjection: sourceProjection.projection,
      });
      const buffer = await exportData(payload);
      downloadExport(buffer, outputFileName, format);
      onClose();
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setExportError(true);
    }
  }

  return {
    format, changeFormat, coordinateTarget, setCoordinateTarget, fields, dispatch,
    scope, changeScope, rowCount, outputFileName, isExporting, canSave, exportError, requestClose, saveExport,
  };
}
