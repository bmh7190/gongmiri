import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { formatFileSize } from "../../domain/format";
import type { ZipInspection } from "../../domain/types";
import "./dataset-summary.css";

type DatasetSummaryProps = {
  inspection: ZipInspection;
  fileName: string;
  fileBytes: number;
  featureCount: number;
  displayedCount: number;
  geometryTypes: string[];
};

type ComponentStatus = {
  label: string;
  descriptionKey: string;
  present: boolean;
  required: boolean;
};

export default function DatasetSummary({
  inspection,
  fileName,
  fileBytes,
  featureCount,
  displayedCount,
  geometryTypes,
}: DatasetSummaryProps) {
  const { t, i18n } = useTranslation();
  const skipped = inspection.layers.filter((layer) => layer.missingEssential.length);
  const components = useMemo<ComponentStatus[]>(() => {
    const layers = inspection.layers.filter((layer) => !layer.missingEssential.length);
    const everyLayerHas = (key: keyof (typeof layers)[number]) =>
      layers.length > 0 && layers.every((layer) => Boolean(layer[key]));
    const everyLayerHasSpatialIndex = layers.length > 0 && layers.every(
      (layer) => layer.hasQix || (layer.hasSbn && layer.hasSbx),
    );

    return [
      { label: ".shp", descriptionKey: "geometryFile", present: everyLayerHas("hasShp"), required: true },
      { label: ".dbf", descriptionKey: "attributeFile", present: everyLayerHas("hasDbf"), required: true },
      { label: ".shx", descriptionKey: "recordIndex", present: everyLayerHas("hasShx"), required: true },
      { label: ".prj", descriptionKey: "projectionFile", present: everyLayerHas("hasPrjFile"), required: false },
      { label: ".cpg", descriptionKey: "encodingFile", present: everyLayerHas("hasCpg"), required: false },
      { label: ".qix/.sbn", descriptionKey: "spatialIndex", present: everyLayerHasSpatialIndex, required: false },
    ];
  }, [inspection.layers]);
  const detectedTypes = geometryTypes.length
    ? geometryTypes
    : [t("summary.noGeometry")];

  return (
    <section className="dataset-summary" aria-labelledby="dataset-summary-title">
      <div>
        <h2 id="dataset-summary-title">{t("summary.compositionTitle")}</h2>
        <small className="dataset-summary__file">{fileName} · {formatFileSize(fileBytes, i18n.language)}</small>
      </div>
      <div className="dataset-summary__overview">
        <article>
          <span>{t("summary.features")}</span>
          <strong>{featureCount.toLocaleString(i18n.language)}</strong>
          {displayedCount < featureCount && (
            <span>{t("summary.sampleSize", { size: displayedCount.toLocaleString(i18n.language) })}</span>
          )}
        </article>
        <article>
          <span>{t("summary.detectedTypes")}</span>
          <div className="dataset-summary__types">
            {detectedTypes.map((type) => <strong key={type}>{type}</strong>)}
          </div>
        </article>
      </div>
      {skipped.length > 0 && (
        <small role="status">
          {t("summary.skippedLayers", { names: skipped.map((layer) => layer.name).join(", ") })}
        </small>
      )}
      <div className="dataset-summary__components">
        {components.map((component) => (
          <div
            key={component.label}
            className={component.present ? "is-present" : "is-missing"}
            aria-label={`${component.label} · ${t(component.present ? "summary.present" : "summary.missing")}`}
          >
            <strong>
              <span aria-hidden="true" />
              {component.label}
            </strong>
            <small>{t(`summary.components.${component.descriptionKey}`)}</small>
            {!component.present && component.required && (
              <em>{t("summary.required")}</em>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
