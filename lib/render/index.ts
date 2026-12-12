// CONTRATO del render (lo implementa el agente de Render; el Motor solo llama a estas funciones).
// Todo es determinista: mismas entradas → misma imagen. Precio y nombre se leen de pelea.negocio.
import type { Campana, Formato, Pelea } from "../types";

export interface PlantillaInfo { id: string; nombre: string; descripcion: string }

/** 3 o 4 plantillas fijas muy bien hechas. El Diseñador elige una por id. */
export const PLANTILLAS: PlantillaInfo[] = [];

export const MEDIDAS: Record<Formato, { w: number; h: number }> = {
  post: { w: 1080, h: 1080 },
  historia: { w: 1080, h: 1920 },
  banner: { w: 1200, h: 628 },
  volante: { w: 1748, h: 2480 }, // A5 a 300 dpi; el PDF incrusta esta imagen
};

/**
 * PNG de una pieza. `intento` 1 = la apuesta del Diseñador (tipografía grande, sin autoajuste);
 * intento ≥ 2 = aplica correcciones (autoajuste de texto, más contraste, encuadre del producto).
 */
export async function renderPieza(
  _pelea: Pelea, _campana: Campana, _formato: Formato, _plantilla: string, _intento: number,
): Promise<Buffer> {
  throw new Error("renderPieza sin implementar");
}

/** Problemas medibles en código (texto que se sale, contraste bajo, letra muy chica). Vacío = ok. */
export async function chequeoPieza(
  _pelea: Pelea, _campana: Campana, _formato: Formato, _plantilla: string, _intento: number,
): Promise<string[]> {
  throw new Error("chequeoPieza sin implementar");
}

/** Volante A5 en PDF (usa el PNG de formato "volante"). */
export async function volantePdf(_pelea: Pelea): Promise<Uint8Array> {
  throw new Error("volantePdf sin implementar");
}

/** Reporte de 1 página en PDF a partir de pelea.reporte, votos y jurados. */
export async function reportePdf(_pelea: Pelea): Promise<Uint8Array> {
  throw new Error("reportePdf sin implementar");
}

/** textos.txt: copy del post, mensaje para WhatsApp y hashtags. */
export function textosTxt(_pelea: Pelea): string {
  throw new Error("textosTxt sin implementar");
}

/** .zip con post.png, historia.png, banner.png, volante.pdf, textos.txt, reporte.pdf */
export async function paqueteZip(_pelea: Pelea): Promise<Uint8Array> {
  throw new Error("paqueteZip sin implementar");
}
