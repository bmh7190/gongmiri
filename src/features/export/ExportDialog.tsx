import { useReducer, useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  FeatureCollectionGeometry,
  ParseMode,
} from "../../domain/types";
import { csvPayload, type ExportFormat } from "../../domain/export-protocol";
import type { ExportProjection } from "../../domain/srid";
import ModalDialog from "../../shared/ModalDialog";
import { downloadExport, exportFileName } from "./download-export";
import ExportFieldPicker from "./ExportFieldPicker";
import { initialSelection, updateSelection } from "./field-selection";
import { useExportWorker } from "./use-export-worker";
import "./export-dialog.css";

type ExportDialogProps = {
  collection: FeatureCollectionGeometry;
  fileName: string;
  parseMode: ParseMode;
  sourceProjection: ExportProjection;
  defaultFields: string[];
  allFields: string[];
  onClose: () => void;
  initialFormat?: ExportFormat;
};

export default function ExportDialog({
  collection,
  fileName,
  parseMode,
  sourceProjection,
  defaultFields,
  allFields,
  onClose,
  initialFormat = "csv",
}: ExportDialogProps) {
  const { t, i18n } = useTranslation();
  const { exportData, isExporting, cancelExport } = useExportWorker();
  const [format, setFormat] = useState<ExportFormat>(initialFormat);
  const [coordinateTarget, setCoordinateTarget] = useState<"wgs84" | "source">("wgs84");
  const [exportError, setExportError] = useState(false);
  const [fields, dispatch] = useReducer(updateSelection, { allFields, defaultFields }, initialSelection);
  const outputFileName = exportFileName(fileName, parseMode, format);
  const disabled = collection.features.length === 0 || fields.selected.length === 0;

  function projectionLabel() {
    switch (sourceProjection.kind) {
      case "available":
        return sourceProjection.code ? "EPSG:" + sourceProjection.code : t("dataset.fileProjection");
      case "mixed": return t("export.mixedProjections");
      case "wgs84": return t("export.sourceSameAsWgs84");
      case "unavailable": return t("export.sourceUnavailable");
    }
  }

  function requestClose() {
    cancelExport();
    onClose();
  }

  async function saveExport() {
    setExportError(false);
    try {
      const buffer = await exportData(format === "csv"
        ? csvPayload(collection, fields.selected)
        : {
            format, collection, fields: fields.selected,
            targetProjection: coordinateTarget === "source" ? sourceProjection.projection : null,
          });
      downloadExport(buffer, outputFileName, format);
      onClose();
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setExportError(true);
    }
  }

  return (
    <ModalDialog
      id="export-dialog"
      className="react-export-dialog"
      aria-labelledby="export-dialog-title"
      onDismiss={requestClose}
    >
      <div className="react-export-dialog__shell">
        <header className="react-export-dialog__header">
          <div>
            <h2 id="export-dialog-title">{t("export.title")}</h2>
            <p>{t("export.count", { count: collection.features.length.toLocaleString(i18n.language) })}</p>
          </div>
          <button
            type="button"
            className="react-export-dialog__close"
            aria-label={t("export.close")}
            onClick={requestClose}
          >
            ×
          </button>
        </header>

        <fieldset className="react-export-dialog__body" disabled={isExporting} aria-labelledby="export-dialog-title">
          <div className="react-export-dialog__format" role="group" aria-label={t("export.format")}>
            {(["csv", "geojson"] as const).map((nextFormat) => (
              <button
                key={nextFormat}
                type="button"
                aria-pressed={format === nextFormat}
                onClick={() => {
                  setFormat(nextFormat);
                  setExportError(false);
                }}
              >
                {nextFormat === "csv" ? "CSV" : "GeoJSON"}
              </button>
            ))}
          </div>

          <p className="react-export-dialog__description">
            {t(format === "csv" ? "export.csvDescription" : "export.geojsonDescription")}
          </p>

          {format === "geojson" ? (
            <label className="react-export-dialog__setting">
              <span>{t("export.coordinates")}</span>
              <select
                value={coordinateTarget}
                onChange={(event) => setCoordinateTarget(event.target.value as "wgs84" | "source")}
              >
                <option value="wgs84">WGS84 · EPSG:4326</option>
                <option value="source" disabled={sourceProjection.projection === null}>{projectionLabel()}</option>
              </select>
            </label>
          ) : (
            <div className="react-export-dialog__format-note">
              <strong>{t("export.csvSettings")}</strong>
              <span>{t("export.csvSettingsDescription")}</span>
            </div>
          )}

          <ExportFieldPicker fields={fields} dispatch={dispatch} />

          {parseMode === "quick" && (
            <p className="react-export-dialog__warning">{t("export.quickWarning")}</p>
          )}
          {fields.selected.length === 0 && (
            <p className="react-export-dialog__warning">{t("export.chooseFields")}</p>
          )}
          {exportError && (
            <p className="react-export-dialog__error" role="alert">{t("export.failed")}</p>
          )}
        </fieldset>

        <footer className="react-export-dialog__footer">
          <div>
            <span>{t("export.fileName")}</span>
            <strong title={outputFileName}>{outputFileName}</strong>
          </div>
          <div>
            <button type="button" onClick={requestClose}>{t("common.cancel")}</button>
            <button
              type="button"
              className="is-primary"
              disabled={disabled || isExporting}
              onClick={() => void saveExport()}
            >
              {isExporting
                ? t("export.preparing")
                : t(format === "csv" ? "export.csv" : "export.geojson")}
            </button>
          </div>
        </footer>
      </div>
    </ModalDialog>
  );
}
