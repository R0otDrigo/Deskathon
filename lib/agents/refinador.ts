// Refi, el Refinador: mejora a las sobrevivientes con las críticas del jurado y conserva lo elogiado.
import { z } from "zod";
import { llmJson } from "../llm";
import type { Campana, Jurado, Pelea, Voto } from "../types";
import { barajar, ctxNegocio, limpiar, momento, palabras, problemaCampana, recortar, rng } from "./comun";
import type { Propuesta } from "./creativos";

export type Refinada = Propuesta & { cambios: string[] };

const CTA: Record<Campana["estilo"], string[]> = {
  oferta: ["Escríbenos y te lo separamos", "Pídelo por WhatsApp ahora"],
  barrio: ["Pasa hoy, vecino", "Te esperamos con cariño"],
  humor: ["Ven y compruébalo", "Corre, que se acaba el antojo"],
};
const VISUAL: Record<Campana["estilo"], string> = {
  oferta: "Producto más grande y más cerca; precio en un círculo que se vea desde lejos",
  barrio: "Luz más cálida y el nombre del negocio bien visible, como letrero de barrio",
  humor: "Menos elementos: la broma arriba en letras grandes y el producto abajo, nítido",
};

export async function refinar(p: Pelea, c: Campana, votos: Voto[], jurados: Jurado[]): Promise<Refinada> {
  const neg = p.negocio;
  const nombre = (id: string) => jurados.find((j) => j.id === id)?.nombre ?? "un jurado";
  const mios = votos.filter((v) => v.a === c.id || v.b === c.id);
  const elogios = mios.filter((v) => v.ganadora === c.id);
  const criticas = mios.filter((v) => v.ganadora !== c.id);

  const schema = z.object({
    concepto: z.string().min(3).max(140), titular: z.string().min(2).max(80), copy: z.string().min(5).max(320),
    cta: z.string().min(2).max(60), visual: z.string().min(5).max(200),
    cambios: z.array(z.string().min(3).max(160)).min(1).max(4),
  }).superRefine((v, ctx) => {
    const e = problemaCampana(v, neg);
    if (e) ctx.addIssue({ code: "custom", message: e });
  });

  const r = await llmJson({
    schema,
    temperature: 0.6,
    system: "Eres Refi, el Refinador. Mejoras campañas publicitarias de negocios pequeños del Perú usando lo que dijo el jurado. Español peruano simple.",
    user: `${ctxNegocio(p)}

Campaña actual:
Titular: ${c.titular}
Texto: ${c.copy}
Llamado: ${c.cta}
Cómo se ve: ${c.visual}

Lo que elogiaron (cuando ganó):
${elogios.map((v) => `- ${nombre(v.jurado)}: ${v.razon}`).join("\n") || "- (nada)"}

Por qué perdió algunos duelos (lo que dijeron al elegir la otra):
${criticas.map((v) => `- ${nombre(v.jurado)}: ${v.razon}`).join("\n") || "- (nada)"}

Mejórala: conserva lo elogiado y corrige lo criticado. Titular máx. 8 palabras, texto máx. 40. No inventes precios ni promociones; el único precio es ${neg.precio}. "cambios": de 1 a 4 frases cortas que digan qué cambiaste y por qué (menciona al jurado si aplica).
Responde solo con JSON con este esquema exacto:
{"concepto":string,"titular":string,"copy":string,"cta":string,"visual":string,"cambios":[string]}`,
    demo: () => {
      const rr = rng(p.id, c.id, "refi");
      const cambios: string[] = [];
      let copy = c.copy;
      const m = momento(neg);
      if (palabras(copy) > 30) {
        copy = recortar(copy.split(/(?<=[.!?])\s/).slice(0, 2).join(" "), 30);
        if (!/[.!?]$/.test(copy)) copy += ".";
        cambios.push("Recorté el texto para que se lea de un vistazo en el celular.");
      }
      if (m && !copy.includes(m)) {
        const extra = ` Te esperamos en la ${m}.`;
        if (palabras(copy + extra) <= 40) { copy += extra; cambios.push(`Agregué que los esperamos en la ${m}, que es lo que busca ${neg.nombre}.`); }
      }
      if (!copy.includes(neg.distrito)) {
        const extra = ` Estamos en ${neg.distrito}.`;
        if (palabras(copy + extra) <= 40) { copy += extra; cambios.push(`Puse el distrito para que los vecinos de ${neg.distrito} sepan que es cerca.`); }
      }
      const cta = barajar(rr, CTA[c.estilo]).find((x) => x !== c.cta) ?? c.cta;
      const critico = criticas[0];
      cambios.push(critico
        ? `Cambié el llamado a "${cta}" para responder a ${nombre(critico.jurado)}, que eligió la otra.`
        : `Cambié el llamado a "${cta}" para que sea más claro.`);
      cambios.push(`Ajusté cómo se ve: ${VISUAL[c.estilo].toLowerCase()}.`);
      if (elogios.length) cambios.push(`Mantuve el titular porque ${nombre(elogios[0].jurado)} lo elogió.`);
      return { concepto: c.concepto, titular: c.titular, copy, cta, visual: VISUAL[c.estilo], cambios: cambios.slice(0, 4) };
    },
  });
  return { ...r, titular: limpiar(r.titular, neg), copy: limpiar(r.copy, neg), cta: limpiar(r.cta, neg) };
}
