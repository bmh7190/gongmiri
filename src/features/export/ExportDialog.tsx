import { useTranslation } from "react-i18next";
import ModalDialog from "../../shared/ModalDialog";
import ExportFieldPicker from "./ExportFieldPicker";
import type { ExportScope } from "./export-scope";
import type { CoordinateTarget } from "./export-request";
import { useExportForm, type ExportFormOptions } from "./use-export-form";
import "./export-dialog.css";

export default function ExportDialog(props: ExportFormOptions) {
  const { collection, filtered, checked = [], parseMode, sourceProjection } = props;
  const { t, i18n } = useTranslation();
  const {
    format, changeFormat, coordinateTarget, setCoordinateTarget, fields, dispatch,
    scope, changeScope, rowCount, outputFileName, isExporting, canSave, exportError, requestClose, saveExport,
  } = useExportForm(props);

  function projectionLabel() {
    switch (sourceProjection.kind) {
      case "available":
        return sourceProjection.code ? "EPSG:" + sourceProjection.code : t("dataset.fileProjection");
      case "mixed": return t("export.mixedProjections");
      case "wgs84": return t("export.sourceSameAsWgs84");
      case "unavailable": return t("export.sourceUnavailable");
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
            <p>{t("export.count", { count: rowCount.toLocaleString(i18n.language) })}</p>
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
                onClick={() => changeFormat(nextFormat)}
              >
                {nextFormat === "csv" ? "CSV" : "GeoJSON"}
              </button>
            ))}
          </div>

          <p className="react-export-dialog__description">
            {t(format === "csv" ? "export.csvDescription" : "export.geojsonDescription")}
          </p>

          <label className="react-export-dialog__setting">
            <span>{t("export.scope")}</span>
            <select name="scope" value={scope} onChange={event => changeScope(event.target.value as ExportScope)}>
              <option value="all">
                {t("export.allRows")} ({collection.features.length.toLocaleString(i18n.language)})
              </option>
              {filtered && (
                <option value="filtered">
                  {t("export.filteredRows")} ({filtered.features.length.toLocaleString(i18n.language)})
                </option>
              )}
              <option value="selected" disabled={!props.checked}>
                {t("export.selectedRows")} ({checked.length.toLocaleString(i18n.language)})
              </option>
            </select>
          </label>
          {rowCount === 0 && (
            <p className="react-export-dialog__warning" role="status">{t("export.noRows")}</p>
          )}

          {format === "geojson" ? (
            <label className="react-export-dialog__setting">
              <span>{t("export.coordinates")}</span>
              <select
                value={coordinateTarget}
                onChange={(event) => setCoordinateTarget(event.target.value as CoordinateTarget)}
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
              disabled={!canSave}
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
