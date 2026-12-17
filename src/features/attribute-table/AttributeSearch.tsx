import { useTranslation } from "react-i18next";
import AttributeFilters from "./AttributeFilters";
import type { TableState } from "./use-table-state";

export default function AttributeSearch({ table }: { table: TableState }) {
  const { t, i18n } = useTranslation();
  const { columnOrder, query, checked } = table;
  const { current, update, reset, result, total, pending } = query;
  const count = result.features.length;
  const formatted = total.toLocaleString(i18n.language);

  return (
    <div className="react-table__tools" role="search" aria-label={t("table.search")}>
      <div className="react-table__search">
        <select aria-label={t("table.searchColumn")} value={current.searchColumn}
          onChange={event => update({ searchColumn: event.target.value })}>
          <option value="">{t("table.allColumns")}</option>
          {columnOrder.map(field => <option key={field} value={field}>{field}</option>)}
        </select>
        <input type="search" aria-label={t("table.search")} placeholder={t("table.search")}
          value={current.text} onChange={event => update({ text: event.target.value })} />
        <button type="button" onClick={reset} disabled={!current.text && !current.searchColumn && !current.filterColumn}>
          {t("table.resetQuery")}
        </button>
      </div>
      <AttributeFilters table={table} />
      <div className="react-table__counts">
        <output aria-busy={pending}>
          {count === total
            ? t("table.rowCount", { formatted })
            : t("table.filteredRowCount", { total: formatted, filtered: count.toLocaleString(i18n.language) })}
          {count === 0 && ` · ${t("table.noMatches")}`}
        </output>
        {checked.ids.size > 0 && (
          <div className="react-table__selection-count">
            <span role="status">
              {t("table.checkedRows", { total: checked.ids.size, visible: checked.rows.length })}
            </span>
            <button type="button" onClick={checked.clear}>{t("table.clearChecked")}</button>
          </div>
        )}
      </div>
    </div>
  );
}
