import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { FeatureId, ParsedDataset, SridCode, ZipInspection } from "../../domain/types";
import { createFeatureLookup } from "../../domain/feature-collection";
import { exportProjection } from "../../domain/srid";
import AttributeTable from "../../features/attribute-table/AttributeTable";
import ExportDialog from "../../features/export/ExportDialog";
import VisualizationControls from "../../features/visualization/VisualizationControls";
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
  const [selected, setSelected] = useState<FeatureId | null>(null);
  const [visibleTableFields, setVisibleTableFields] = useState<string[]>([]);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const exportTriggerRef = useRef<HTMLButtonElement | null>(null);
  const { visualization, hasPoints, update } = useVisualization(dataset);
  const lookup = useMemo(() => dataset && createFeatureLookup(dataset.collection), [dataset]);

  const handleOpenExport = useCallback((trigger: HTMLButtonElement) => {
    exportTriggerRef.current = trigger;
    setIsExportOpen(true);
  }, []);

  const handleCloseExport = useCallback(() => {
    setIsExportOpen(false);
    window.requestAnimationFrame(() => exportTriggerRef.current?.focus());
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeResultPanel]);

  if (!dataset) return null;
  const { collection, result } = dataset;
  const feature = (selected ? lookup?.(selected) : undefined) ?? collection.features[0];
  const selectedId = feature?.id?.toString() ?? null;
  const sourceProjection = exportProjection(inspection, srid);
  const code = srid ?? inspection.detectedSridCode;
  function projectionLabel() {
    if (sourceProjection) return code ? "EPSG:" + code : t("dataset.fileProjection");
    if (inspection.mixedProjections && (!inspection.hasPrj || !srid)) return t("export.mixedProjections");
    if (code === 4326) return t("export.sourceSameAsWgs84");
    return t("export.sourceUnavailable");
  }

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
              collection={collection}
              selectedFeature={feature}
              onSelect={setSelected}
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
          <ColumnQualityPanel columns={result.columns} />
        </section>
        <section
          id="result-panel-table"
          className={`react-result-panel${activeResultPanel === "table" ? " is-mobile-active" : ""}`}
          role="tabpanel"
          aria-labelledby="result-tab-table"
        >
          <AttributeTable
            collection={collection}
            columns={result.columns}
            selectedId={selectedId}
            onSelect={setSelected}
            onVisibleColumnOrderChange={setVisibleTableFields}
            onExport={handleOpenExport}
            exportOpen={isExportOpen}
          />
        </section>
      </div>
      {isExportOpen && (
        <ExportDialog
          collection={collection}
          fileName={result.fileName}
          parseMode={dataset.mode}
          sourceProjection={sourceProjection}
          sourceProjectionLabel={projectionLabel()}
          allFields={result.columns.map((column) => column.name)}
          defaultFields={visibleTableFields}
          onClose={handleCloseExport}
        />
      )}
    </>
  );
}
