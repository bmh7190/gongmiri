export type AttributeRow = {
  id: string;
  properties: Record<string, unknown>;
};

export const isEmptyAttribute = (value: unknown) =>
  value == null || (typeof value === "string" && value.trim() === "");

const searchableValue = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

export const compareAttributeValues = (left: unknown, right: unknown): number => {
  const leftEmpty = left === null || left === undefined || left === "";
  const rightEmpty = right === null || right === undefined || right === "";
  if (leftEmpty || rightEmpty) {
    if (leftEmpty && rightEmpty) return 0;
    return leftEmpty ? 1 : -1;
  }
  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }
  return searchableValue(left).localeCompare(searchableValue(right), undefined, {
    numeric: true,
    sensitivity: "base",
  });
};
