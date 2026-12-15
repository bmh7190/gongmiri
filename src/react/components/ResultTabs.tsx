import type { KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";

const panels = ["map", "quality", "table"] as const;
export type ResultPanel = typeof panels[number];

type TabProps = {
  active: ResultPanel;
  onChange: (panel: ResultPanel) => void;
};

export default function ResultTabs({ active, onChange }: TabProps) {
  const { t } = useTranslation();
  const handleResultTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    panel: ResultPanel,
  ) => {
    const currentIndex = panels.indexOf(panel);
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % panels.length;
    if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + panels.length) % panels.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = panels.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextPanel = panels[nextIndex]!;
    onChange(nextPanel);
    document.getElementById(`result-tab-${nextPanel}`)?.focus();
  };

  return (
    <div className="react-result-tabs" role="tablist" aria-label={t("tabs.label")}>
      {panels.map((panel) => (
        <button
          key={panel}
          id={`result-tab-${panel}`}
          type="button"
          role="tab"
          aria-selected={active === panel}
          aria-controls={`result-panel-${panel}`}
          tabIndex={active === panel ? 0 : -1}
          onClick={() => onChange(panel)}
          onKeyDown={(event) => handleResultTabKeyDown(event, panel)}
        >
          {t(`tabs.${panel}`)}
        </button>
      ))}
    </div>
  );
}
