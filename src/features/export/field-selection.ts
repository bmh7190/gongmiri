export type FieldSelection = {
  order: string[];
  selected: string[];
};

export type FieldAction =
  | { type: "all" }
  | { type: "clear" }
  | { type: "toggle"; field: string };

export function initialSelection({ allFields, defaultFields }: {
  allFields: string[];
  defaultFields: string[];
}): FieldSelection {
  const remaining = new Set(allFields);
  const selected: string[] = [];
  for (const field of defaultFields) {
    if (!remaining.has(field)) continue;
    selected.push(field);
    remaining.delete(field);
  }
  return { order: [...selected, ...Array.from(remaining).sort()], selected };
}

export function updateSelection(state: FieldSelection, action: FieldAction): FieldSelection {
  const { order, selected } = state;
  switch (action.type) {
    case "all":
      return { order, selected: order };
    case "clear":
      return { order, selected: [] };
    case "toggle": {
      // Export always follows the table order, regardless of the search or click order.
      const next = new Set(selected);
      if (next.has(action.field)) next.delete(action.field);
      else next.add(action.field);
      return { order, selected: order.filter(field => next.has(field)) };
    }
  }
}

export function filterFields(order: string[], query: string, locale: string) {
  const search = query.trim().toLocaleLowerCase(locale);
  if (!search) return order;
  return order.filter(field => field.toLocaleLowerCase(locale).includes(search));
}
