// Fuentes TTF estáticas (Satori no lee WOFF2 ni variables) y medición de texto con fontkit.
// Satori y la medición usan los mismos archivos, así que el chequeo mide lo que de verdad se dibuja.
import { readFileSync } from "fs";
import path from "path";
import fontkit from "@pdf-lib/fontkit";

export type FuenteId = "grotesk" | "groteskMedio" | "inter" | "interSemi" | "interBold" | "interBlack" | "anton";

const ARCHIVOS: Record<FuenteId, { archivo: string; familia: string; peso: 400 | 500 | 600 | 700 | 800 }> = {
  grotesk: { archivo: "SpaceGrotesk-Bold.ttf", familia: "Space Grotesk", peso: 700 },
  groteskMedio: { archivo: "SpaceGrotesk-Medium.ttf", familia: "Space Grotesk", peso: 500 },
  inter: { archivo: "Inter-Regular.ttf", familia: "Inter", peso: 400 },
  interSemi: { archivo: "Inter-SemiBold.ttf", familia: "Inter", peso: 600 },
  interBold: { archivo: "Inter-Bold.ttf", familia: "Inter", peso: 700 },
  interBlack: { archivo: "Inter-ExtraBold.ttf", familia: "Inter", peso: 800 },
  anton: { archivo: "Anton-Regular.ttf", familia: "Anton", peso: 400 },
};

const buffers = new Map<FuenteId, Buffer>();
export function bufferFuente(id: FuenteId): Buffer {
  let b = buffers.get(id);
  if (!b) {
    b = readFileSync(path.join(process.cwd(), "assets", "fonts", ARCHIVOS[id].archivo));
    buffers.set(id, b);
  }
  return b;
}

/** Fuentes en el formato que pide Satori. */
export function fuentesSatori() {
  return (Object.keys(ARCHIVOS) as FuenteId[]).map((id) => ({
    name: ARCHIVOS[id].familia,
    data: bufferFuente(id),
    weight: ARCHIVOS[id].peso,
    style: "normal" as const,
  }));
}

/** Estilo CSS (fontFamily + fontWeight) para una fuente. */
export function css(id: FuenteId) {
  return { fontFamily: ARCHIVOS[id].familia, fontWeight: ARCHIVOS[id].peso };
}

const fonts = new Map<FuenteId, fontkit.Font>();
function font(id: FuenteId) {
  let f = fonts.get(id);
  if (!f) { f = fontkit.create(bufferFuente(id)); fonts.set(id, f); }
  return f;
}

/** Ancho en px de `texto` con la fuente y tamaño dados (incluye letterSpacing en px). */
export function ancho(texto: string, id: FuenteId, size: number, tracking = 0): number {
  const f = font(id);
  const run = f.layout(texto);
  return (run.advanceWidth / f.unitsPerEm) * size + tracking * Math.max(0, [...texto].length - 1);
}

/** Parte el texto en líneas (por palabras) que no pasen de maxW. Una palabra sola más ancha queda en su línea. */
export function partir(texto: string, id: FuenteId, size: number, maxW: number, tracking = 0): string[] {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  const lineas: string[] = [];
  let actual = "";
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (!actual || ancho(prueba, id, size, tracking) <= maxW) actual = prueba;
    else { lineas.push(actual); actual = p; }
  }
  if (actual) lineas.push(actual);
  return lineas;
}
