import { lazy, Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ParsedDataset, SridCode, ZipInspection } from "../../domain/types";
import { exportProjection } from "../../domain/srid";
import AttributeTable from "../../features/attribute-table/AttributeTable";
import { useTableState } from "../../features/attribute-table/use-table-state";
import { useExportDialog } from "../../features/export/use-export-dialog";
import ExportDialog from "../../features/export/ExportDialog";
import VisualizationControls from "../../features/visualization/VisualizationControls";
import { useFeatureSelection } from "../hooks/use-feature-selection";
import { useVisualization } from "../hooks/use-visualization";
import ColumnQualityPanel from "./ColumnQualityPanel";
import ResultTabs, { type ResultPanel } from "./ResultTabs";

const MapViewer = lazy(() => import("../../features/map-viewer/MapViewer"));

type ResultProps = {
  dataset?: ParsedDataset;
  inspection: ZipInspection;
  srid: SridCode | null;
};

export default function ResultPanels({ dataset, inspection, srid }: ResultProps) {
  const { t } = useTranslation();
  const [activeResultPanel, setActiveResultPanel] = useState<ResultPanel>("map");
  const exportDialog = useExportDialog();
  const { visualization, hasPoints, update } = useVisualization(dataset);
  const table = useTableState(dataset?.result.columns, dataset?.collection);
  const visible = table.query.result;
  const { feature, selectedId, select } = useFeatureSelection(visible);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeResultPanel]);

  if (!dataset) return null;
  const { collection, result } = dataset;

  return (
    <>
      <div className="react-summary">
        <ResultTabs active={activeResultPanel} onChange={setActiveResultPanel} />
        <section
          id="result-panel-map"
          className={`react-result-panel${activeResultPanel === "map" ? " is-mobile-active" : ""}`}
          role="tabpanel"
          aria-labelledby="result-tab-map"
        >
          <Suspense fallback={<div className="react-map-loading">{t("map.loading")}</div>}>
            <MapViewer
              collection={visible}
              totalRows={collection.features.length}
              onReset={visible === collection ? undefined : table.query.reset}
              selectedFeature={feature}
              onSelect={select}
              visualization={visualization}
              toolbar={(
                <VisualizationControls
                  columns={result.columns}
                  settings={visualization}
                  hasPoints={hasPoints}
                  onChange={update}
                />
              )}
            />
          </Suspense>
        </section>
        <section
          id="result-panel-quality"
          className={`react-result-panel${activeResultPanel === "quality" ? " is-mobile-active" : ""}`}
          role="tabpanel"
          aria-labelledby="result-tab-quality"
        >
          <ColumnQualityPanel columns={result.columns} mode={dataset.mode} />
        </section>
        <section
          id="result-panel-table"
          className={`react-result-panel${activeResultPanel === "table" ? " is-mobile-active" : ""}`}
          role="tabpanel"
          aria-labelledby="result-tab-table"
        >
          <AttributeTable
            table={table}
            selectedId={selectedId}
            onSelect={select}
            onExport={exportDialog.open}
            exportOpen={exportDialog.request !== null}
          />
        </section>
      </div>
      {exportDialog.request !== null && (
        <ExportDialog
          collection={collection}
          filtered={visible === collection ? undefined : visible}
          checked={table.checked.ids.size ? table.checked.rows : undefined}
          fileName={result.fileName}
          parseMode={dataset.mode}
          sourceProjection={exportProjection(inspection, srid)}
          allFields={result.columns.map((column) => column.name)}
          defaultFields={exportDialog.request.fields}
          onClose={exportDialog.close}
        />
      )}
    </>
  );
}
