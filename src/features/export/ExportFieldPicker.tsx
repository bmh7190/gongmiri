import { useState, type Dispatch } from "react";
import { useTranslation } from "react-i18next";
import { filterFields, type FieldAction, type FieldSelection } from "./field-selection";

type PickerProps = {
  fields: FieldSelection;
  dispatch: Dispatch<FieldAction>;
};

export default function ExportFieldPicker({ fields, dispatch }: PickerProps) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState("");
  const visible = filterFields(fields.order, query, i18n.language);
  const selected = new Set(fields.selected);

  return (
    <section className="react-export-dialog__fields" aria-labelledby="export-fields-title">
      <div className="react-export-dialog__fields-header">
        <div>
          <strong id="export-fields-title">{t("export.fieldsTitle")}</strong>
          <span>{t("export.fields", { selected: selected.size, total: fields.order.length })}</span>
        </div>
        <div>
          <button type="button" onClick={() => dispatch({ type: "all" })}>
            {t("export.selectAllFields")}
          </button>
          <button type="button" onClick={() => dispatch({ type: "clear" })}>
            {t("export.clearFields")}
          </button>
        </div>
      </div>
      <input
        type="search"
        value={query}
        aria-label={t("export.searchFields")}
        placeholder={t("export.searchFieldsPlaceholder")}
        onChange={event => setQuery(event.target.value)}
      />
      <div className="react-export-dialog__field-list">
        {visible.map(field => (
          <label key={field}>
            <input
              type="checkbox"
              checked={selected.has(field)}
              onChange={() => dispatch({ type: "toggle", field })}
            />
            <span title={field}>{field}</span>
          </label>
        ))}
        {visible.length === 0 && <p>{t("export.noMatchingFields")}</p>}
      </div>
    </section>
  );
}
