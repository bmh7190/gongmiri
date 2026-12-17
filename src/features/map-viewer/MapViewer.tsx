import { useTranslation } from "react-i18next";
import { useMemo, type ReactNode } from "react";
import type {
  FeatureCollectionGeometry,
  FeatureGeometry,
  FeatureId,
  VisualizationConfig,
} from "../../domain/types";
import { useMapLibre } from "./use-maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import "./map-viewer.css";

type MapViewerProps = {
  collection: FeatureCollectionGeometry | null;
  selectedFeature?: FeatureGeometry;
  totalRows: number;
  onReset?: () => void;
  onSelect: (id: FeatureId) => void;
  visualization: VisualizationConfig;
  toolbar?: ReactNode;
};

export default function MapViewer(props: MapViewerProps) {
  const { t, i18n } = useTranslation();
  const { containerRef, error } = useMapLibre({
    ...props,
    popupTitle: t("map.properties"),
  });
  const { collection, totalRows, onReset } = props;
  const count = collection?.features.length ?? 0;
  const hasGeometry = useMemo(() => collection?.features.some(feature => feature.geometry), [collection]);
  const emptyMessage = count ? t("map.noGeometry") : t(onReset ? "table.noMatches" : "map.empty");

  return (
    <section className="react-map" aria-labelledby="react-map-title">
      <div className="react-map__header">
        <div>
          <h2 id="react-map-title">{t("map.title")}</h2>
          {onReset && (
            <p role="status">
              {t("table.filteredRowCount", {
                total: totalRows.toLocaleString(i18n.language),
                filtered: count.toLocaleString(i18n.language),
              })}
            </p>
          )}
        </div>
        {onReset && (
          <button className="react-map__reset" type="button" onClick={onReset}>{t("map.clearFilters")}</button>
        )}
      </div>
      {props.toolbar}
      <div className="react-map__canvas">
        <div ref={containerRef} className="react-map__container" />
        {!hasGeometry && <div className="react-map__empty">{emptyMessage}</div>}
        {hasGeometry && error && <div className="react-map__error">{t("map.basemapError")}</div>}
      </div>
    </section>
  );
}
