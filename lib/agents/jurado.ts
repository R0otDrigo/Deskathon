// El Jurado: cada comprador sintético compara dos campañas y vota en primera persona, con evidencia.
import { z } from "zod";
import { llmJson } from "../llm";
import type { Campana, Estilo, Jurado, Pelea } from "../types";
import { ctxNegocio, elegir, palabras, recortar, rng } from "./comun";

export interface VotoCrudo { ganadora: "A" | "B"; razon: string; evidencia: string }

const esquema = z.object({
  ganadora: z.enum(["A", "B"]),
  razon: z.string().min(5).refine((s) => palabras(s) <= 25, "La razón debe tener máximo 25 palabras."),
  evidencia: z.string(),
});

/** Qué estilo le jala más a este jurado (solo para el modo demo). */
export function gusto(j: Jurado): Estilo {
  const t = `${j.valora} ${j.perfil}`.toLowerCase();
  if (/precio|plata|rinda|caro|barato|presupuesto|cobr|sorpresa|alcance|rapidez|rápido/.test(t)) return "oferta";
  if (/confianza|trato|casero|cariño|sazón|famil|higiene|siempre|vecin/.test(t)) return "barrio";
  if (/foto|moda|original|bonito|redes|facha|instagram|compartir/.test(t)) return "humor";
  return elegir(rng(j.id, j.nombre), ["oferta", "barrio", "humor"] as Estilo[]);
}

// Sin repetir el titular: el evento de voto ya dice cuál eligió.
const RAZON: Record<Estilo, ((j: Jurado, d: string) => string)[]> = {
  oferta: [
    (j) => `Me quedo con esta: veo el precio al toque, y yo valoro ${j.valora}.`,
    () => `Esta va directo: sé cuánto pago y dónde. La otra me hace pensar mucho.`,
    (j) => `Elijo esta porque no soporto ${j.rechaza} y aquí todo está clarito.`,
    () => `Con esta ya sé qué pedir y cuánto llevar. Eso me ahorra tiempo.`,
    (j) => `Esta me convence más: pienso en ${j.valora}, y aquí lo veo de una.`,
  ],
  barrio: [
    (j) => `Esta me suena a mi barrio; busco ${j.valora} y aquí lo siento.`,
    () => `Me quedo con esta: me da confianza, como comprarle a la vecina de siempre.`,
    (j) => `Esta me llega más. La otra parece de cadena y yo valoro ${j.valora}.`,
    (_, d) => `Elijo esta: se siente hecha por gente de ${d}, no por una marca lejana.`,
    (j) => `Esta me da ganas de ir a saludar. Para mí cuenta mucho ${j.valora}.`,
  ],
  humor: [
    () => `Esta me sacó una sonrisa y se la pasaría a mis amigos. La otra es un post más.`,
    () => `Elijo esta: se nota en redes y me dan ganas de ir a ver.`,
    (j) => `Me hizo gracia y igual me deja claro lo que busco: ${j.valora}.`,
    () => `Esta la compartiría en mi estado. La otra la paso de largo.`,
    () => `Me quedo con esta, se ve fresca. La otra no me dice nada nuevo.`,
  ],
};

export async function votar(
  p: Pelea, j: Jurado, a: Campana, b: Campana, opts: { sinEvidencia?: boolean } = {},
): Promise<VotoCrudo> {
  const ficha = (c: Campana) => `Titular: ${c.titular}\nTexto: ${c.copy}\nLlamado: ${c.cta}\nCómo se ve: ${c.visual}`;
  return llmJson({
    schema: esquema,
    temperature: 0.3,
    system: `Eres ${j.nombre}, ${j.edad} años, de ${j.distrito}. ${j.perfil}. Valoras: ${j.valora}. Rechazas: ${j.rechaza}.
Lo que sabes de tu barrio: "${j.evidencia.texto}". Hablas en primera persona, como cliente peruano, sin palabras técnicas.`,
    user: `${ctxNegocio(p)}

Te muestran dos campañas de este negocio. ¿Cuál te haría comprar?

Campaña A:
${ficha(a)}

Campaña B:
${ficha(b)}

Debes elegir una. "razon": máximo 25 palabras, en primera persona, ligada a tu perfil. "evidencia": cita el dato de tu barrio que respalda tu voto (si ninguno aplica, deja "").
Responde solo con JSON con este esquema exacto:
{"ganadora":"A"|"B","razon":string,"evidencia":string}`,
    demo: () => {
      const r = rng(p.id, j.id, a.id, b.id, a.titular, b.titular);
      const g = gusto(j);
      const puntos = (c: Campana) => rng(c.titular)() * 0.6 + (c.estilo === g ? 0.45 : 0) + (c.cambios?.length ? 0.1 : 0) + r() * 0.5;
      const ganaA = puntos(a) >= puntos(b);
      const w = ganaA ? a : b;
      let razon = elegir(r, RAZON[w.estilo])(j, p.negocio.distrito);
      if (palabras(razon) > 25) razon = recortar(razon, 24) + "…";
      return { ganadora: ganaA ? "A" : "B", razon, evidencia: opts.sinEvidencia ? "" : recortar(j.evidencia.texto, 22) };
    },
  });
}
