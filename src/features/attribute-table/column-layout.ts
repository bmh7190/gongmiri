import { arrayMove } from "@dnd-kit/sortable";

type Side = "start" | "end";
export type ColumnLayout = {
  order: string[];
  hidden: Set<string>;
  start: string[];
  end: string[];
};

export type ColumnAction =
  | { type: "move"; from: string; to: string }
  | { type: "toggle"; id: string }
  | { type: "pin"; id: string; side: Side }
  | { type: "showAll" };

export function initialLayout(order: string[]): ColumnLayout {
  return { order, hidden: new Set(), start: [], end: [] };
}

function move(ids: string[], from: string, to: string) {
  const before = ids.indexOf(from);
  const after = ids.indexOf(to);
  return before < 0 || after < 0 ? ids : arrayMove(ids, before, after);
}

export function updateLayout(state: ColumnLayout, action: ColumnAction): ColumnLayout {
  switch (action.type) {
    case "move":
      return {
        ...state,
        order: move(state.order, action.from, action.to),
        start: move(state.start, action.from, action.to),
        end: move(state.end, action.from, action.to),
      };
    case "toggle": {
      const hidden = new Set(state.hidden);
      if (hidden.has(action.id)) hidden.delete(action.id);
      else hidden.add(action.id);
      return { ...state, hidden };
    }
    case "pin": {
      const { id, side } = action;
      const sides = {
        start: state.start.filter((key) => key !== id),
        end: state.end.filter((key) => key !== id),
      };
      if (!state[side].includes(id)) sides[side].push(id);
      return { ...state, ...sides };
    }
    case "showAll":
      return { ...state, hidden: new Set() };
  }
}

// The grid and export dialog share exactly the same visible column order.
export function resolveLayout({ order, hidden, start, end }: ColumnLayout) {
  const pins = new Map<string, Side>();
  for (const id of start) pins.set(id, "start");
  for (const id of end) pins.set(id, "end");
  const middle = order.filter((id) => !pins.has(id));
  const visible = [...start, ...middle, ...end].filter((id) => !hidden.has(id));
  return { visible, pins };
}
