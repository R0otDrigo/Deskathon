// Dani, el Diseñador: elige plantilla para la ganadora y arma las 4 piezas (precio y nombre salen del dueño).
import { z } from "zod";
import { llmJson } from "../llm";
import { PLANTILLA_POR_ESTILO, PLANTILLAS, renderPieza } from "../render";
import type { Campana, Formato, Pelea } from "../types";
import { aviso, ctxNegocio, decir, NOMBRE } from "./comun";

export const FORMATOS: Formato[] = ["post", "historia", "banner", "volante"];
export const NOMBRE_FORMATO: Record<Formato, string> = {
  post: "el post cuadrado", historia: "la historia", banner: "el banner", volante: "el volante",
};

export async function elegirPlantilla(p: Pelea, c: Campana): Promise<string> {
  if (!PLANTILLAS.length) return "base";
  const ids = PLANTILLAS.map((t) => t.id) as [string, ...string[]];
  const r = await llmJson({
    schema: z.object({ plantilla: z.enum(ids), razon: z.string().max(160) }),
    temperature: 0.3,
    system: "Eres Dani, el Diseñador. Eliges la plantilla gráfica que mejor encaja con una campaña. Español peruano simple.",
    user: `${ctxNegocio(p)}

Campaña ganadora: "${c.titular}" — ${c.concepto}. Estilo: ${c.estilo}. Cómo debe verse: ${c.visual}

Plantillas disponibles:
${PLANTILLAS.map((t) => `- ${t.id}: ${t.nombre}. ${t.descripcion}`).join("\n")}

Elige una. "razon": una frase corta.
Responde solo con JSON con este esquema exacto:
{"plantilla":string,"razon":string}`,
    demo: () => {
      const t = PLANTILLAS.find((x) => x.id === PLANTILLA_POR_ESTILO[c.estilo]) ?? PLANTILLAS[0];
      return { plantilla: t.id, razon: `${t.descripcion.split(".")[0].toLowerCase()}; le va a una campaña ${c.estilo === "oferta" ? "de oferta directa" : c.estilo === "barrio" ? "de barrio" : "con humor"}` };
    },
  });
  const nombre = PLANTILLAS.find((t) => t.id === r.plantilla)?.nombre ?? r.plantilla;
  await aviso(p, "disenador", `${NOMBRE.disenador}: uso la plantilla "${nombre}": ${r.razon}.`);
  return r.plantilla;
}

/** Renderiza una pieza (verifica que de verdad sale la imagen) y lo anuncia. */
export async function disenar(p: Pelea, c: Campana, formato: Formato, plantilla: string, intento: number): Promise<Buffer> {
  const png = await renderPieza(p, c, formato, plantilla, intento);
  await decir(p, "disenador", "pieza.renderizada",
    intento === 1
      ? `${NOMBRE.disenador}: terminé ${NOMBRE_FORMATO[formato]}.`
      : `${NOMBRE.disenador}: corregí ${NOMBRE_FORMATO[formato]} (intento ${intento}).`,
    { formato, intento, plantilla }, 500, 1000);
  return png;
}
