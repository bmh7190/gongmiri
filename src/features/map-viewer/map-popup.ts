import { Popup, type LngLat, type Map } from "maplibre-gl";

export function createFeaturePopup(
  map: Map,
  position: LngLat,
  title: string,
  properties: Record<string, unknown>,
) {
  return new Popup({ closeButton: true, closeOnMove: false, maxWidth: "340px" })
    .setLngLat(position)
    .setDOMContent(createPopupContent(title, properties))
    .addTo(map);
}

const createPopupContent = (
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
