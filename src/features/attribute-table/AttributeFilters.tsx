import { useTranslation } from "react-i18next";
import { emptyFilter, type AttributeQuery } from "./attribute-query";
import type { TableState } from "./use-table-state";

export default function AttributeFilters({ table }: { table: TableState }) {
  const { t } = useTranslation();
  const { current, update, numeric, error } = table.query;
  const { filterColumn, presence } = current;

  return (
    <details className="react-table__filters">
      <summary>{t("table.filters")}{filterColumn && ` · ${filterColumn}`}</summary>
      <div className="react-table__conditions">
        <label>
          {t("table.filterColumn")}
          <select value={filterColumn}
            onChange={event => update({ ...emptyFilter, filterColumn: event.target.value })}>
            <option value="">{t("table.noFilter")}</option>
            {table.columnOrder.map(field => <option key={field} value={field}>{field}</option>)}
          </select>
        </label>
        {filterColumn && (
          <label>
            {t("table.emptyFilter")}
            <select value={presence}
              onChange={event => update({ presence: event.target.value as AttributeQuery["presence"] })}>
              <option value="any">{t("table.emptyAll")}</option>
              <option value="empty">{t("table.emptyOnly")}</option>
              <option value="filled">{t("table.filledOnly")}</option>
            </select>
          </label>
        )}
        {numeric && presence !== "empty" && (["min", "max"] as const).map(key => (
          <label key={key}>
            {t(key === "min" ? "table.minimum" : "table.maximum")}
            <input name={key} inputMode="decimal" value={current[key]}
              aria-invalid={Boolean(error)} aria-describedby={error ? "range-error" : undefined}
              onChange={event => update({ [key]: event.target.value })} />
          </label>
        ))}
      </div>
      {error && <p role="alert" id="range-error">{t(`table.${error}`)}</p>}
    </details>
  );
}
