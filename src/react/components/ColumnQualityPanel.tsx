import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ColumnStat, ParseMode } from "../../domain/types";

const PAGE_SIZE = 9;

export function columnWarnings(column: ColumnStat) {
  const warnings: ("mostlyEmpty" | "singleValue" | "mixedType")[] = [];
  if (column.empty > column.filled) warnings.push("mostlyEmpty");
  if (column.uniqueCount === 1) warnings.push("singleValue");
  if (column.dataType === "mixed") warnings.push("mixedType");
  return warnings;
}

type QualityProps = { columns: ColumnStat[]; mode: ParseMode };

export default function ColumnQualityPanel({ columns, mode }: QualityProps) {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const pageCount = Math.ceil(columns.length / PAGE_SIZE);
  const start = (page - 1) * PAGE_SIZE;
  const visible = columns.slice(start, start + PAGE_SIZE);

  return (
    <>
      <h2>{t("summary.columnQuality")}</h2>
      {mode === "quick" && <p className="react-columns-note">{t("summary.sampleQuality")}</p>}
      <div className="react-columns">
        {visible.map((column) => (
          <article key={column.name}>
            <div>
              <strong>{column.name || t("summary.unnamed")}</strong>
              <span>{column.dataType}</span>
            </div>
            <progress max="100" value={column.fillRate} />
            <small>
              {column.fillRate.toLocaleString(i18n.language, {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}% {t("summary.filled")}
            </small>
            <div className="react-column-meta">
              <span>
                {t("summary.emptyCount", {
                  count: column.empty.toLocaleString(i18n.language),
                })}
              </span>
              <span>
                {column.uniqueCount === null
                  ? t("summary.uniqueOverflow")
                  : t("summary.uniqueCount", {
                      count: column.uniqueCount.toLocaleString(i18n.language),
                    })}
              </span>
            </div>
            <ul className="react-column-warnings">
              {columnWarnings(column).map(warning => (
                <li key={warning}>{t(`summary.warning.${warning}`)}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      {visible.length === 0 && (
        <p className="react-columns-empty">{t("summary.noColumns")}</p>
      )}
      {pageCount > 1 && (
        <nav className="react-columns-pagination" aria-label={t("summary.pagination")}>
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            {t("summary.previousPage")}
          </button>
          <span aria-live="polite">
            {t("summary.pageStatus", {
              current: page,
              total: pageCount,
            })}
          </span>
          <button
            type="button"
            disabled={page === pageCount}
            onClick={() => setPage((current) => (
              Math.min(pageCount, current + 1)
            ))}
          >
            {t("summary.nextPage")}
          </button>
        </nav>
      )}
    </>
  );
}
