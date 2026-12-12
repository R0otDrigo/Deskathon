// Los tres Creativos: Óscar (Oferta directa), Rocío (Emocional de barrio) y Memo (Humor o tendencia).
import { z } from "zod";
import { llmJson } from "../llm";
import type { Campana, Estilo, Investigacion, Pelea } from "../types";
import { barajar, CREATIVO, ctxInvestigacion, ctxNegocio, limpiar, momento, OBJETIVO, problemaCampana, rng, rubroDe } from "./comun";

export type Propuesta = Pick<Campana, "concepto" | "titular" | "copy" | "cta" | "visual">;

const GUIA: Record<Estilo, string> = {
  oferta: "Oferta directa: el producto y su precio claro al frente, beneficio concreto, llamado a la acción fuerte. Nada de rodeos.",
  barrio: "Emocional de barrio: cercanía, la caserita, el vecino, el sabor de casa, orgullo del distrito. Cálido, sin cursilería.",
  humor: "Humor o tendencia: una broma corta o un formato de redes (POV, spoiler, \"nadie:\"), con jerga peruana suave que no ofenda.",
};

const campanaZ = z.object({
  concepto: z.string().min(3).max(140), titular: z.string().min(2).max(80), copy: z.string().min(5).max(320),
  cta: z.string().min(2).max(60), visual: z.string().min(5).max(200),
});

type Ctx = { P: string; D: string; N: string; pr: string; G: string; G2: string; C: string; M: string; nuevo: boolean };
type Plantilla = (c: Ctx) => Propuesta;

const DEMO: Record<Estilo, Plantilla[]> = {
  oferta: [
    (c) => ({ titular: `${c.P} a ${c.pr}`, copy: `${c.P} ${c.G}, preparado al momento en ${c.N}. Sin vueltas: ${c.pr} y te lo llevas. Estamos en ${c.D}${c.M ? `, te esperamos ${c.M}` : ""}.`, cta: "Escríbenos por WhatsApp", concepto: "Precio claro y producto protagonista", visual: "Producto grande al centro, precio enorme en un círculo de color, fondo liso" }),
    (c) => ({ titular: `Tu ${c.C} de siempre, precio claro`, copy: `En ${c.N} no hay letra chica: ${c.P} a ${c.pr}. ${c.G.charAt(0).toUpperCase() + c.G.slice(1)} y atención rápida en ${c.D}. Pasa o pídelo por WhatsApp.`, cta: "Pide el tuyo ahora", concepto: "Confianza: lo que ves es lo que pagas", visual: "Foto del producto con etiqueta de precio tipo cartel de mercado" }),
    (c) => ({ titular: c.nuevo ? `Llegó ${c.P}` : `${c.pr} bien invertidos`, copy: `${c.nuevo ? "Recién salido" : "Lo de siempre, bien hecho"}: ${c.P} ${c.G2}. ${c.pr}, listo al toque${c.M ? ` ${c.M}` : ""}. ${c.N}, en ${c.D}.`, cta: "Ven hoy", concepto: c.nuevo ? "Lanzamiento con precio claro" : "Valor por lo que pagas", visual: "Producto en primer plano, franja de color con el precio y la dirección" }),
    (c) => ({ titular: `Pide ya tu ${c.C} en ${c.D}`, copy: `${c.P} a ${c.pr}. Rápido, rico y sin colas. Escríbenos, te lo separamos y solo pasas a recoger en ${c.N}.`, cta: "Sepáralo por WhatsApp", concepto: "Comodidad: pide y recoge", visual: "Celular con chat de WhatsApp junto al producto, precio destacado" }),
  ],
  barrio: [
    (c) => ({ titular: `El sabor de ${c.D} tiene nombre`, copy: `En ${c.N} te conocemos por tu nombre. ${c.P} ${c.G}, como lo hacemos desde siempre para los vecinos de ${c.D}. Pasa a saludar${c.M ? ` ${c.M}` : ""}.`, cta: "Te esperamos, vecino", concepto: "Orgullo del distrito y trato de casa", visual: "Producto sobre mesa de madera, luz cálida, letras escritas a mano" }),
    (c) => ({ titular: `Como en casa, pero sin lavar platos`, copy: `${c.P} ${c.G2}, hecho con cariño en ${c.N}. Para la familia, para el trabajo o para darte un gustito. Aquí en ${c.D}, a ${c.pr}.`, cta: "Pásate por aquí", concepto: "El cariño de lo casero", visual: "Manos sirviendo el producto, colores tierra, foto cercana" }),
    (c) => ({ titular: `Tu caserita ya te está esperando`, copy: `Cada mañana abrimos pensando en ti. ${c.P} ${c.G}, con la yapa de una sonrisa. ${c.N}, tu lugar de confianza en ${c.D}.`, cta: "Ven y salúdanos", concepto: "La caserita de confianza", visual: "La dueña sonriendo con el producto, fondo del local" }),
    (c) => ({ titular: `Hecho con cariño para el barrio`, copy: `En ${c.D} nos cuidamos entre vecinos. Por eso ${c.P} sale ${c.G2}, como para la familia. ${c.N} te espera${c.M ? ` ${c.M}` : ""}.`, cta: "Visítanos hoy", concepto: "Vecinos que se cuidan", visual: "Producto al centro con fachada del barrio difuminada atrás" }),
  ],
  humor: [
    (c) => ({ titular: `Spoiler: hoy toca ${c.C}`, copy: `Ya sabes cómo termina tu día: con ${c.P} de ${c.N} en la mano. ${c.G2.charAt(0).toUpperCase() + c.G2.slice(1)} y a ${c.pr}. No te hagas el difícil, estamos en ${c.D}.`, cta: "Ven a confirmar el spoiler", concepto: "Spoiler de redes: el final ya se sabe", visual: "Producto con sello de \"SPOILER\" en diagonal, colores vivos" }),
    (c) => ({ titular: `POV: encontraste tu ${c.C} favorito`, copy: `Tú, llegando a ${c.N} sin expectativas. Luego pruebas ${c.P} y ya fue: cliente fijo. Pasa por ${c.D} y vive tu propio POV.`, cta: "Haz tu POV", concepto: "Formato POV de redes", visual: "Foto en primera persona sosteniendo el producto, texto estilo historia" }),
    (c) => ({ titular: `Nivel de antojo: ${c.D}`, copy: `Escala del 1 al 10, ¿cuánto quieres ${c.P}? Si dijiste más de 5, ${c.N} te espera. ${c.G.charAt(0).toUpperCase() + c.G.slice(1)}, a ${c.pr}.`, cta: "Calma tu antojo hoy", concepto: "Medidor de antojo", visual: "Barra de antojo al máximo junto al producto, estilo meme" }),
    (c) => ({ titular: `Nadie: … Yo: antojo de ${c.C}`, copy: `Tu cuerpo pidiendo ${c.P} y tú haciéndote el fuerte. Ya, ríndete: ${c.N} te espera en ${c.D}, ${c.G2}.`, cta: "Ríndete al antojo", concepto: "Meme \"nadie:\" con el antojo", visual: "Texto tipo meme arriba, producto grande abajo, fondo plano" }),
  ],
};

function demoCampanas(p: Pelea, estilo: Estilo, n: number, evitar: string[], sal: string): { campanas: Propuesta[] } {
  const ng = p.negocio;
  const R = rubroDe(ng);
  const r = rng(p.id, ng.producto, ng.distrito, estilo, sal);
  const m = momento(ng);
  const esComida = ["jugos", "cafe", "postres", "comida"].includes(R.clave);
  const [G, G2] = barajar(r, R.ganchos);
  const ctx: Ctx = {
    P: ng.producto, D: ng.distrito, N: ng.nombre, pr: ng.precio, G, G2, C: R.cosa,
    M: m ? (m === "mañana" ? "desde temprano" : `en la ${m}`) : "", nuevo: ng.objetivo === "lanzar_producto",
  };
  const ok = barajar(r, DEMO[estilo]).map((f) => f(ctx))
    .filter((c) => !problemaCampana(c, ng) && !evitar.some((t) => t.toLowerCase() === c.titular.toLowerCase()))
    .filter((c) => esComida || !/platos/.test(c.titular)); // "sin lavar platos" solo tiene gracia si se come o se toma
  // Si el producto es muy largo y casi nada entra en 8 palabras, uso el genérico del rubro.
  const extra = barajar(r, DEMO[estilo]).map((f) => f({ ...ctx, P: R.cosa.charAt(0).toUpperCase() + R.cosa.slice(1), D: "tu barrio" }))
    .filter((c) => !problemaCampana(c, ng));
  return { campanas: [...ok, ...extra].slice(0, n) };
}

/** n campañas del creativo de `estilo`. `evitar` = titulares que ya existen (para pedir otra distinta). */
export async function crearCampanas(p: Pelea, inv: Investigacion, estilo: Estilo, n = 2, evitar: string[] = [], sal = ""): Promise<Propuesta[]> {
  const neg = p.negocio;
  const schema = z.object({ campanas: z.array(campanaZ).length(n) }).superRefine((v, ctx) => {
    for (const c of v.campanas) {
      const e = problemaCampana(c, neg);
      if (e) ctx.addIssue({ code: "custom", message: e });
    }
  });
  const yo = CREATIVO[estilo];
  const r = await llmJson({
    schema,
    temperature: 1.0,
    system: `Eres ${yo.nombre}, creativo publicitario peruano. Tu estilo fijo es ${GUIA[estilo]} Escribes en español peruano natural, sin anglicismos innecesarios.`,
    user: `${ctxNegocio(p)}

Lo que encontró la investigación:
${ctxInvestigacion(inv)}

Propón ${n} campañas MUY distintas entre sí, con tu estilo, para ${OBJETIVO[neg.objetivo]}.
Reglas:
- "titular": máximo 8 palabras.
- "copy": máximo 40 palabras.
- No inventes precios, descuentos, 2x1, regalos ni promociones. El único precio que existe es ${neg.precio} (puedes no ponerlo).
- No cambies el nombre del negocio: ${neg.nombre}.
- "visual": cómo debe verse la pieza (composición, colores, foto).
${evitar.length ? `- No repitas ni te parezcas a estos titulares: ${evitar.map((t) => `"${t}"`).join(", ")}.` : ""}
Responde solo con JSON con este esquema exacto:
{"campanas":[{"concepto":string,"titular":string,"copy":string,"cta":string,"visual":string}]}`,
    demo: () => demoCampanas(p, estilo, n, evitar, sal),
  });
  // Última defensa en código: si algo se coló, se limpia.
  return r.campanas.map((c) => ({ ...c, titular: limpiar(c.titular, neg), copy: limpiar(c.copy, neg), cta: limpiar(c.cta, neg) }));
}

/** Parecido entre titulares (0..1) por palabras en común. */
export function parecido(a: string, b: string): number {
  const w = (s: string) => new Set(s.toLowerCase().normalize("NFD").replace(/[^\w\s]/g, "").split(/\s+/).filter((x) => x.length > 2));
  const A = w(a), B = w(b);
  if (!A.size || !B.size) return 0;
  const comun = [...A].filter((x) => B.has(x)).length;
  return comun / Math.min(A.size, B.size);
}
