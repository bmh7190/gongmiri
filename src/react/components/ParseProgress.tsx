import { useTranslation } from "react-i18next";
import type { ParseProgress as Progress } from "../../domain/parser-protocol";

type ProgressProps = { progress?: Progress; onCancel: () => void };

export default function ParseProgress({ progress, onCancel }: ProgressProps) {
  const { t } = useTranslation();
  return (
    <div className="react-progress" role="status" aria-live="polite" aria-atomic="true">
      <div>
        <strong>
          {t("progress." + (progress?.code ?? "unzipping"), {
            current: progress?.currentLayer,
            total: progress?.totalLayers,
          })}
        </strong>
        {progress && <span>{progress.percent}%</span>}
      </div>
      <progress max="100" value={progress?.percent} />
      <div className="react-progress__actions">
        <button type="button" onClick={onCancel}>{t("common.cancel")}</button>
      </div>
    </div>
  );
}
