// Modo enjambre (plan Agencia): 200 perfiles generados en código desde los arquetipos; votan en grupos de 20.
import { z } from "zod";
import { llmJson } from "../llm";
import type { Campana, EnjambreCelda, Jurado, Pelea, Segmento } from "../types";
import { aviso, ctxNegocio, decir, DISTRITOS, elegir, enParalelo, palabras, pausa, recortar, rng, segmentosDe } from "./comun";
import { repartir } from "./casting";
import { gusto } from "./jurado";

export interface Perfil {
  id: string; segmento: string; arquetipo: string; edad: number; distrito: string;
  presupuesto: "ajustado" | "medio" | "holgado"; habito: string; perfil: string; valora: string;
}

const HABITOS = ["compra todos los días", "compra los fines de semana", "pide por WhatsApp", "compra de paso al trabajo", "compra cuando hay antojo", "compra para la familia", "descubre negocios en redes"];
const PRESUPUESTOS: Perfil["presupuesto"][] = ["ajustado", "medio", "holgado"];
export const TOTAL = 200;
const LOTE = 20;

/** Variaciones en código (edad, distrito, presupuesto, hábito) hasta `total`, repartidas por peso de segmento. */
export function generarPerfiles(p: Pelea, arquetipos: Jurado[], segs: Segmento[], total = TOTAL): Perfil[] {
  const r = rng(p.id, "enjambre");
  const cuotas = repartir(segs, total);
  const out: Perfil[] = [];
  segs.forEach((s, i) => {
    const base = arquetipos.filter((a) => a.segmento === s.id);
    const fuente = base.length ? base : arquetipos;
    for (let k = 0; k < cuotas[i]; k++) {
      const a = fuente[k % fuente.length];
      out.push({
        id: `e${out.length + 1}`, segmento: s.id, arquetipo: a.id,
        edad: Math.max(16, Math.min(80, a.edad + Math.round((r() - 0.5) * 12))),
        distrito: r() < 0.65 ? a.distrito : elegir(r, DISTRITOS),
        presupuesto: elegir(r, PRESUPUESTOS), habito: elegir(r, HABITOS), perfil: a.perfil, valora: a.valora,
      });
    }
  });
  return out;
}

const RAZONES: Record<Campana["estilo"], string[]> = {
  oferta: ["Veo el precio y listo, sin vueltas", "Me dice cuánto pago, eso me basta", "Clarito y directo, así compro"],
  barrio: ["Me suena a mi barrio, me da confianza", "Se siente cercano, como la caserita", "Me recuerda a lo de casa"],
  humor: ["Me hizo reír, lo comparto", "Se ve fresco, como de redes", "Me llamó la atención al toque"],
};

async function evaluarLote(p: Pelea, lote: Perfil[], finalistas: Campana[], arquetipos: Jurado[]) {
  const ids = finalistas.map((c) => c.id) as [string, ...string[]];
  const schema = z.object({
    votos: z.array(z.object({
      perfil: z.string(), campana: z.enum(ids),
      razon: z.string().refine((s) => palabras(s) <= 15, "Razón de máximo 15 palabras."),
    })).length(lote.length),
  });
  const r = await llmJson({
    schema,
    temperature: 0.5,
    system: "Simulas a compradores peruanos que opinan sobre campañas de un negocio. Cada uno vota según su perfil, en primera persona y en pocas palabras.",
    user: `${ctxNegocio(p)}

Campañas finalistas:
${finalistas.map((c) => `- ${c.id}: "${c.titular}" — ${c.copy}`).join("\n")}

Compradores:
${lote.map((x) => `- ${x.id}: ${x.edad} años, ${x.distrito}. ${x.perfil}. Valora ${x.valora}. Presupuesto ${x.presupuesto}, ${x.habito}.`).join("\n")}

Para cada comprador, elige la campaña que lo haría comprar y una razón de máximo 15 palabras.
Responde solo con JSON con este esquema exacto:
{"votos":[{"perfil":string,"campana":string,"razon":string}]}`,
    demo: () => ({
      votos: lote.map((x) => {
        const rr = rng(p.id, x.id);
        const a = arquetipos.find((j) => j.id === x.arquetipo);
        const g = a ? gusto(a) : "oferta";
        const pts = (c: Campana) => rng(c.titular)() * 0.5 + (c.estilo === g ? 0.5 : 0)
          + (x.presupuesto === "ajustado" && c.estilo === "oferta" ? 0.3 : 0)
          + (x.habito.includes("redes") && c.estilo === "humor" ? 0.3 : 0) + rr() * 0.6;
        const w = [...finalistas].sort((m, n) => pts(n) - pts(m))[0];
        return { perfil: x.id, campana: w.id, razon: elegir(rr, RAZONES[w.estilo]) };
      }),
    }),
  });
  // Cada voto se asigna al perfil por orden si el id no coincide (el modelo a veces renumera).
  return r.votos.map((v, i) => ({ ...v, perfil: lote.find((x) => x.id === v.perfil) ?? lote[i] }));
}

export async function correrEnjambre(p: Pelea, arquetipos: Jurado[], finalistas: Campana[]): Promise<EnjambreCelda[]> {
  const segs = segmentosDe(p);
  const perfiles = generarPerfiles(p, arquetipos, segs);
  const nombreSeg = (id: string) => segs.find((s) => s.id === id)?.nombre ?? id;
  await aviso(p, "enjambre", `${perfiles.length} compradores (variaciones de los ${arquetipos.length} tipos) van a opinar sobre las ${finalistas.length} finalistas, de 20 en 20.`);
  const celdas: EnjambreCelda[] = segs.flatMap((s) => finalistas.map((c) => ({ segmento: s.id, campana: c.id, votos: 0 })));
  let evaluados = 0;
  const lotes = Array.from({ length: Math.ceil(perfiles.length / LOTE) }, (_, i) => perfiles.slice(i * LOTE, (i + 1) * LOTE));
  await enParalelo(lotes, 5, async (lote) => {
    await pausa(300, 2500); // en demo los lotes no llegan todos juntos: el contador sube de 20 en 20
    const votos = await evaluarLote(p, lote, finalistas, arquetipos);
    for (const v of votos) {
      const c = celdas.find((x) => x.segmento === v.perfil.segmento && x.campana === v.campana);
      if (c) c.votos++;
    }
    evaluados += votos.length;
    const ej = votos[0];
    const tit = finalistas.find((c) => c.id === ej.campana)?.titular ?? ej.campana;
    await decir(p, "enjambre", "enjambre.progreso",
      `${evaluados} de ${perfiles.length} opinaron. De ${ej.perfil.distrito} (${nombreSeg(ej.perfil.segmento).toLowerCase()}): "${recortar(ej.razon, 15)}" → ${tit}.`,
      { evaluados, total: perfiles.length, celdas: celdas.map((x) => ({ ...x })) }, 400, 1000);
  });
  return celdas;
}
