import { useRef } from "react";
import { useTranslation } from "react-i18next";
import DatasetControls from "../features/dataset-controls/DatasetControls";
import DatasetSummary from "../features/dataset-summary/DatasetSummary";
import { DownloadDetectionPrompt, useDownloadDetection } from "../features/download-detection/DownloadDetection";
import InvalidZipDialog from "../features/invalid-zip/InvalidZipDialog";
import AppHeader from "./components/AppHeader";
import FileDropZone from "./components/FileDropZone";
import ParseProgress from "./components/ParseProgress";
import ResultPanels from "./components/ResultPanels";
import { useDataset } from "./hooks/use-dataset";
import "pretendard/dist/web/variable/pretendardvariable.css";
import "./styles.css";

export default function App() {
  const { t } = useTranslation();
  const downloadDetection = useDownloadDetection();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const { state, source, openFile, changeSettings, cancel, retry, closeInvalid } = useDataset();
  const dataset = state.phase === "ready" ? state.dataset : undefined;
  const loading = state.phase === "reading" || state.phase === "parsing";
  const empty = state.phase === "empty" || state.phase === "invalid";
  const showDropZone = empty || state.phase === "error";

  function dismissInvalidZip(chooseAnother: boolean) {
    closeInvalid();
    if (chooseAnother) window.setTimeout(() => fileInput.current?.click(), 0);
    else window.requestAnimationFrame(() => fileInput.current?.focus());
  }

  return (
    <main className="react-app">
      <a className="react-skip-link" href="#viewer-content">{t("common.skipToContent")}</a>
      <AppHeader
        downloadDetection={downloadDetection}
        onOpenFile={dataset || state.phase === "chooseSrid" ? () => fileInput.current?.click() : undefined}
      >
        {source && (
          <DatasetControls
            inspection={source.inspection}
            encoding={source.input.encoding}
            sridOverride={source.input.srid}
            parseMode={source.input.mode}
            requiresSrid={state.phase === "chooseSrid"}
            disabled={loading}
            onEncodingChange={(encoding) => changeSettings({ encoding })}
            onSridChange={(srid) => changeSettings({ srid })}
            onParseModeChange={(mode) => changeSettings({ mode })}
          />
        )}
      </AppHeader>
      <DownloadDetectionPrompt detection={downloadDetection} />
      {state.phase === "ready" && (
        <DatasetSummary
          inspection={state.source.inspection}
          fileName={state.dataset.result.fileName}
          fileBytes={state.source.input.fileBytes}
          featureCount={state.dataset.totalFeatures}
          displayedCount={state.dataset.displayedFeatures}
          geometryTypes={state.dataset.result.geometryTypes}
        />
      )}
      <section
        id="viewer-content"
        tabIndex={-1}
        className={`react-grid${empty ? " is-empty" : ""}${showDropZone ? "" : " is-viewer"}`}
      >
        <input
          id="zip-file"
          ref={fileInput}
          className="react-zip-input"
          type="file"
          hidden={!showDropZone}
          accept=".zip,application/zip"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void openFile(file);
          }}
        />
        {showDropZone && <FileDropZone inputId="zip-file" onFile={openFile} showHint={empty} />}
        <div className={`react-status${dataset ? " has-result" : ""}`} aria-busy={loading}>
          {loading && (
            <ParseProgress
              progress={state.phase === "parsing" ? state.progress : undefined}
              onCancel={cancel}
            />
          )}
          {state.phase === "chooseSrid" && <p role="status">{t("dataset.sridRequired", { layers: state.source.inspection.unresolvedLayers.join(", ") })}</p>}
          {state.phase === "error" && (
            <div className="react-error" role="alert">
              <p>{t(state.errorKey, { layer: state.layer })}</p>
              {source && <button type="button" onClick={retry}>{t("common.retry")}</button>}
            </div>
          )}
          {source && (
            <ResultPanels
              key={source.fileId}
              dataset={dataset}
              inspection={source.inspection}
              srid={source.input.srid}
            />
          )}
        </div>
      </section>
      {state.phase === "invalid" && (
        <InvalidZipDialog
          issue={state.issue}
          onClose={() => dismissInvalidZip(false)}
          onChooseAnother={() => dismissInvalidZip(true)}
        />
      )}
    </main>
  );
}
