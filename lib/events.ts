import { appendEvento } from "./store";
import type { Agente, DatosEvento, Evento, TipoEvento } from "./types";

/** Cada paso de cada agente pasa por aquí: queda guardado y la pantalla lo recibe por SSE. */
export function emit<T extends TipoEvento>(
  pelea: string, agente: Agente, tipo: T, mensaje: string, datos?: DatosEvento[T],
): Promise<Evento> {
  return appendEvento({ pelea, hora: new Date().toISOString(), agente, tipo, mensaje, datos });
}
