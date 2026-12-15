import { iter, type ZipItem } from "but-unzip";

const extensions = ["shp", "shx", "dbf", "prj", "cpg", "qix", "sbn", "sbx"] as const;
type Extension = typeof extensions[number];
const required = ["shp", "dbf", "shx"] as const;
type Layer = { path: string } & Partial<Record<Extension, ZipItem>>;
type CompleteLayer = Layer & Record<typeof required[number], ZipItem>;

export function isCompleteLayer(layer: Layer): layer is CompleteLayer {
  return required.every((key) => layer[key] !== undefined);
}

export function missingFiles(layer: Layer) {
  return required.filter((key) => !layer[key]).map((key) => "." + key);
}

// Keep the directory in the identity, but delay decompression until a component is needed.
export function indexZip(buffer: ArrayBuffer): Layer[] {
  const layers = new Map<string, Layer>();
  for (const entry of iter(new Uint8Array(buffer))) {
    const filename = entry.filename.replaceAll("\\", "/").replace(/^(?:\.\/)+/, "");
    const dot = filename.lastIndexOf(".");
    if (dot <= filename.lastIndexOf("/") + 1) continue;
    const extension = filename.slice(dot + 1).toLowerCase() as Extension;
    if (!extensions.includes(extension)) continue;
    const path = filename.slice(0, dot);
    const layer: Layer = layers.get(path) ?? { path };
    if (layer[extension]) throw new Error("duplicateLayerFile");
    layer[extension] = entry;
    layers.set(path, layer);
  }
  return Array.from(layers.values());
}

export async function readText(entry?: ZipItem): Promise<string | undefined> {
  if (!entry) return undefined;
  return new TextDecoder().decode(await entry.read()).trim() || undefined;
}

export async function readBuffer(entry: ZipItem): Promise<ArrayBuffer> {
  const bytes = await entry.read();
  if (bytes.buffer instanceof ArrayBuffer && bytes.byteLength === bytes.buffer.byteLength) {
    return bytes.buffer;
  }
  return Uint8Array.from(bytes).buffer;
}
