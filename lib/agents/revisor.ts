// Revi, la Revisora: mira cada pieza (chequeo en código + visión) y la aprueba o la devuelve al Diseñador.
import { z } from "zod";
import { llmJson } from "../llm";
import { chequeoPieza } from "../render";
import type { Campana, Formato, Pelea } from "../types";
import { decir, NOMBRE } from "./comun";
import { NOMBRE_FORMATO } from "./disenador";

export const MAX_INTENTOS = 3; // 1 apuesta + 2 rondas de corrección

const esquema = z.object({ aprobada: z.boolean(), motivo: z.string().max(200) });

export interface Revision { aprobada: boolean; motivo?: string }

export async function revisar(
  p: Pelea, c: Campana, formato: Formato, plantilla: string, intento: number, png: Buffer,
): Promise<Revision> {
  const n = p.negocio;
  const problemas = await chequeoPieza(p, c, formato, plantilla, intento);
  let motivo = problemas.join("; ");
  let sinVision = false;
  if (!motivo) {
    // Si el modelo no acepta imágenes o no responde, la pieza no se traba: quedan los chequeos medibles.
    const v = await llmJson({
      schema: esquema,
      temperature: 0.1,
      images: [`data:image/png;base64,${png.toString("base64")}`],
      system: "Eres Revi, la Revisora. Revisas piezas gráficas antes de entregarlas a un negocio pequeño. Eres estricta pero justa. Español peruano simple.",
      user: `Revisa esta pieza (${formato}). Debe cumplir:
- El precio exacto "${n.precio}" se lee claro (si aparece un precio distinto, recházala).
- El nombre exacto "${n.nombre}" se lee claro.
- Se ve el producto (${n.producto}) y no está cortado.
- El titular "${c.titular}" está completo, sin faltas de ortografía, y se lee bien (buen contraste, letra no muy chica).
Si todo está bien: aprobada true y motivo "". Si no: aprobada false y un motivo concreto y corto (qué está mal y dónde).
Responde solo con JSON con este esquema exacto:
{"aprobada":boolean,"motivo":string}`,
      demo: () => ({ aprobada: true, motivo: "" }),
    }).catch((e) => { console.error("[revisor] sin revisión visual:", e); sinVision = true; return { aprobada: true, motivo: "" }; });
    if (!v.aprobada) motivo = v.motivo || "algo no se lee bien";
  }
  const quien = NOMBRE.revisor;
  const pieza = NOMBRE_FORMATO[formato];
  if (!motivo) {
    await decir(p, "revisor", "revisor.aprobada", sinVision
      ? `${quien}: apruebo ${pieza} por sus medidas: el texto entra y tiene buen contraste. Esta vez no pude mirar la imagen.`
      : `${quien}: apruebo ${pieza}. Precio y nombre exactos, todo se lee.`, { formato, intento }, 250, 600);
    return { aprobada: true };
  }
  if (intento >= MAX_INTENTOS) {
    const nota = `Aprobada con nota: ${motivo}`;
    await decir(p, "revisor", "revisor.aprobada", `${quien}: ${pieza} ya pasó 2 correcciones; la apruebo con una nota: ${motivo}.`, { formato, intento }, 250, 600);
    return { aprobada: true, motivo: nota };
  }
  await decir(p, "revisor", "revisor.rechazada", `${quien}: rechazo ${pieza}: ${motivo}. Se lo devuelvo a Dani.`, { formato, intento, motivo }, 900, 1600);
  return { aprobada: false, motivo };
}
