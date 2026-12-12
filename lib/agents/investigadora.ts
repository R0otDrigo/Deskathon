// Invés, la Investigadora: busca competencia, precios, reseñas y lenguaje del barrio. Solo hechos con fuente.
import { z } from "zod";
import { llmJson } from "../llm";
import { buscar, hayBusqueda, type Resultado } from "../search";
import type { Hallazgo, Investigacion, Pelea } from "../types";
import { aviso, barajar, ctxNegocio, decir, NOMBRE, rng, rubroDe } from "./comun";

const lista = z.array(z.string()).max(6);
const esquemaWeb = z.object({
  competidores: lista, precios: lista, resenas: lista, lenguajeLocal: lista, horarios: lista,
  hallazgos: z.array(z.object({ texto: z.string().min(8), fuente: z.number().int().min(0) })).min(3).max(8),
});
const esquemaRubro = esquemaWeb.extend({
  hallazgos: z.array(z.object({ texto: z.string().min(8) })).min(3).max(8),
});

const SYSTEM = `Eres Invés, investigadora de mercado para negocios pequeños del Perú. Escribes en español peruano simple.
Solo afirmas lo que está en los datos que te dan. No inventas cifras, nombres de locales ni enlaces.`;

const mencionaDistrito = (rs: Resultado[], d: string) =>
  rs.filter((r) => `${r.titulo} ${r.contenido}`.toLowerCase().includes(d.toLowerCase())).length;

async function buscarVarias(qs: string[]): Promise<Resultado[]> {
  const listas = await Promise.all(qs.map((q) => buscar(q, 5).catch(() => [] as Resultado[])));
  const vistos = new Set<string>();
  return listas.flat().filter((r) => r.url && !vistos.has(r.url) && vistos.add(r.url));
}

export async function investigar(p: Pelea): Promise<Investigacion> {
  const n = p.negocio;
  const ag = "investigadora" as const;
  const R = rubroDe(n);
  const quien = NOMBRE.investigadora;
  let inv: Investigacion;

  if (hayBusqueda()) {
    await aviso(p, ag, `${quien}: busco ${R.plural} en ${n.distrito}, sus precios y lo que dicen sus clientes.`);
    let nivel: Investigacion["nivel"] = "distrito";
    let rs = await buscarVarias([
      `${n.rubro} ${n.producto} precio ${n.distrito} Lima`,
      `${n.rubro} ${n.distrito} reseñas opiniones`,
      `${n.rubro} ${n.distrito} horario atención`,
    ]);
    if (mencionaDistrito(rs, n.distrito) < 2) {
      nivel = "ciudad";
      rs = [...rs, ...(await buscarVarias([`${n.rubro} ${n.producto} precios Lima`, `mejores ${R.plural} Lima reseñas`]))];
      if (rs.length < 3) {
        nivel = "rubro";
        rs = [...rs, ...(await buscarVarias([`${n.rubro} Perú tendencias consumidores`]))];
      }
    }
    rs = rs.slice(0, 12);
    if (!rs.length) return sinBusqueda(p, "La búsqueda no trajo resultados: uso lo que se sabe del rubro.");

    const r = await llmJson({
      schema: esquemaWeb,
      temperature: 0.2,
      system: SYSTEM,
      user: `${ctxNegocio(p)}

Resultados de búsqueda (numerados):
${rs.map((x, i) => `[${i}] ${x.titulo} — ${x.url}\n${x.contenido}`).join("\n\n")}

Extrae de 3 a 8 hallazgos útiles para entender a los clientes de este negocio (competencia, precios, quejas y elogios, palabras que usa la gente, horarios). Cada hallazgo debe salir de un resultado y citar su número en "fuente". Frases cortas (máx. 25 palabras).
Responde solo con JSON con este esquema exacto:
{"competidores":[string],"precios":[string],"resenas":[string],"lenguajeLocal":[string],"horarios":[string],"hallazgos":[{"texto":string,"fuente":number}]}`,
      demo: () => {
        const hs = rs.slice(0, 6).map((x, i) => ({ texto: x.contenido.split(/(?<=[.!?])\s/)[0].slice(0, 160) || x.titulo, fuente: i }));
        while (hs.length < 3) hs.push({ texto: rs[0].titulo, fuente: 0 });
        return { competidores: rs.slice(0, 3).map((x) => x.titulo), precios: [], resenas: [], lenguajeLocal: R.lenguaje, horarios: R.horarios, hallazgos: hs };
      },
    });
    // Nunca inventar URLs: la fuente sale del índice de los resultados reales; si el índice no existe, se descarta.
    const hallazgos: Hallazgo[] = r.hallazgos
      .filter((h) => rs[h.fuente])
      .map((h) => ({ texto: h.texto, fuente: { titulo: rs[h.fuente].titulo, url: rs[h.fuente].url } }));
    if (hallazgos.length < 3) throw new Error("Pocos hallazgos con fuente");
    inv = { nivel, competidores: r.competidores, precios: r.precios, resenas: r.resenas, lenguajeLocal: r.lenguajeLocal, horarios: r.horarios, hallazgos };
    const donde = nivel === "distrito" ? n.distrito : nivel === "ciudad" ? `toda Lima (de ${n.distrito} encontré poco)` : `el rubro en general (de ${n.distrito} no encontré casi nada)`;
    await anunciar(p, inv, `${quien}: revisé ${rs.length} páginas sobre ${R.plural} en ${donde}.`);
    return inv;
  }
  return sinBusqueda(p, `${quien}: no tengo búsqueda web, así que uso lo que se sabe de ${R.plural}. No pongo enlaces.`);

  async function sinBusqueda(p: Pelea, aviso: string): Promise<Investigacion> {
    const r = await llmJson({
      schema: esquemaRubro,
      temperature: 0.2,
      system: SYSTEM,
      user: `${ctxNegocio(p)}

No hay búsqueda web disponible. Escribe de 3 a 8 hallazgos de conocimiento general y prudente sobre el rubro en Lima (competencia, rangos de precio típicos, quejas y elogios comunes, palabras que usa la gente, horarios). No inventes nombres de locales, cifras exactas ni enlaces. Frases cortas (máx. 25 palabras) que empiecen con "Suele", "En general" o similar.
Responde solo con JSON con este esquema exacto:
{"competidores":[string],"precios":[string],"resenas":[string],"lenguajeLocal":[string],"horarios":[string],"hallazgos":[{"texto":string}]}`,
      demo: () => {
        const r = rng(n.rubro, n.producto, n.distrito, p.id);
        const base = [
          ...R.competencia,
          `En ${R.plural} de barrio, un ${R.cosa} suele costar ${R.rango}`,
          ...R.resenas, R.lenguaje[0], R.horarios[0],
        ];
        return {
          competidores: R.competencia, precios: [`Rango típico: ${R.rango}`], resenas: R.resenas,
          lenguajeLocal: R.lenguaje, horarios: R.horarios,
          hallazgos: barajar(r, base).slice(0, 5 + Math.floor(r() * 2)).map((texto) => ({ texto })),
        };
      },
    });
    inv = { nivel: "rubro", competidores: r.competidores, precios: r.precios, resenas: r.resenas, lenguajeLocal: r.lenguajeLocal, horarios: r.horarios, hallazgos: r.hallazgos.map((h) => ({ texto: h.texto })) };
    await anunciar(p, inv, aviso);
    return inv;
  }

  async function anunciar(p: Pelea, inv: Investigacion, intro: string) {
    await aviso(p, ag, intro);
    for (const h of inv.hallazgos) {
      await decir(p, ag, "investigacion.hallazgo", `${quien}: ${h.texto}`, { hallazgo: h, nivel: inv.nivel }, 600, 1200);
    }
  }
}
