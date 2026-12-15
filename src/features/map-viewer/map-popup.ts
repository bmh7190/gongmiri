export const createPopupContent = (
  title: string,
  properties: Record<string, unknown>,
) => {
  const root = document.createElement("div");
  root.className = "react-map-popup";
  const heading = document.createElement("strong");
  heading.textContent = title;
  root.append(heading);
  const list = document.createElement("dl");
  for (const [name, value] of Object.entries(properties)) {
    if (value === null || value === undefined) continue;
    const term = document.createElement("dt");
    term.textContent = name;
    const description = document.createElement("dd");
    description.textContent = String(value);
    description.title = String(value);
    list.append(term, description);
  }
  root.append(list);
  return root;
};
