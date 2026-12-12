// Repo, el Reportero: explica por qué ganó, por qué perdieron las otras y cuándo publicar, con los votos reales.
import { z } from "zod";
import { llmJson } from "../llm";
import type { Pelea, Reporte } from "../types";
import { ctxNegocio, momento, recortar, segmentosDe } from "./comun";

export async function reportar(p: Pelea): Promise<Reporte> {
  const camp = (id: string) => p.campanas.find((c) => c.id === id)!;
  const jur = (id: string) => p.jurados.find((j) => j.id === id)?.nombre ?? "Un comprador";
  const g = camp(p.ganadora!);
  const otras = p.campanas.filter((c) => c.id !== g.id);
  const stats = p.campanas.map((c) => {
    const jugados = p.votos.filter((v) => v.a === c.id || v.b === c.id);
    return `${c.id} "${c.titular}" (${c.creativo}, ${c.estado}, puntaje ${Math.round(c.elo)}): ganó ${jugados.filter((v) => v.ganadora === c.id).length} de ${jugados.length} duelos`;
  });
  const votosTxt = p.votos.map((v) => `ronda ${v.ronda}: ${jur(v.jurado)} eligió ${v.ganadora} entre ${v.a} y ${v.b}: "${v.razon}" (evidencia: ${v.evidencia})`);
  const segTxt = p.enjambre?.length
    ? `Enjambre (votos por segmento y campaña): ${p.enjambre.map((e) => `${e.segmento}/${e.campana}=${e.votos}`).join(", ")}`
    : "";
  const agencia = p.plan === "agencia";

  const schema = z.object({
    porQueGano: z.string().min(10).max(600),
    porQuePerdieron: z.array(z.object({ campana: z.string(), motivo: z.string().max(300) })),
    cuandoPublicar: z.string().min(5).max(300),
    riesgos: z.array(z.string().max(240)).max(5).optional(),
  });

  const r = await llmJson({
    schema,
    temperature: 0.3,
    system: "Eres Repo, el Reportero. Explicas resultados de una prueba de campañas a la dueña de un negocio pequeño, en español peruano simple, sin palabras técnicas (di \"puntaje\", nunca \"Elo\"). Solo usas los votos y datos que te dan.",
    user: `${ctxNegocio(p)}

Ganadora: ${g.id} "${g.titular}". Alternativa: ${p.alternativa ?? "-"}.
Campañas:
${stats.join("\n")}

Votos:
${votosTxt.join("\n")}
${segTxt}
Horarios de la investigación: ${p.investigacion?.horarios.join(" / ") || "-"}

Escribe: "porQueGano" (2 o 3 frases citando a jurados por su nombre), "porQuePerdieron" (una entrada por cada otra campaña: ${otras.map((c) => c.id).join(", ")}), "cuandoPublicar" (días y horas concretos según la investigación)${agencia ? ', y "riesgos" (2 a 4: segmentos donde la ganadora no convence y qué cuidar; recuerda que es una prueba previa, no una predicción de ventas)' : ""}.
Responde solo con JSON con este esquema exacto:
{"porQueGano":string,"porQuePerdieron":[{"campana":string,"motivo":string}],"cuandoPublicar":string${agencia ? ',"riesgos":[string]' : ""}}`,
    demo: () => {
      const gana = p.votos.filter((v) => v.ganadora === g.id);
      const citas = [...gana.filter((v) => v.ronda === 3), ...gana.filter((v) => v.ronda === 1)]
        .filter((v, i, arr) => arr.findIndex((x) => x.jurado === v.jurado) === i).slice(0, 2);
      const jugados = p.votos.filter((v) => v.a === g.id || v.b === g.id).length;
      const porQueGano = `"${g.titular}" terminó con ${Math.round(g.elo)} puntos y ganó ${gana.length} de ${jugados} duelos. `
        + citas.map((v) => `${jur(v.jurado)} dijo: "${v.razon}"`).join(" ")
        + (citas[0]?.evidencia ? ` Y se apoya en lo que vimos del barrio: ${recortar(citas[0].evidencia, 18)}.` : "");
      const porQuePerdieron = otras.map((c) => {
        const derrota = p.votos.find((v) => (v.a === c.id || v.b === c.id) && v.ganadora !== c.id);
        const fase = c.estado === "eliminada" ? "Quedó fuera en la primera ronda" : "Llegó a la final pero quedó atrás";
        return {
          campana: c.id,
          motivo: derrota
            ? `${fase} (${Math.round(c.elo)} puntos). ${jur(derrota.jurado)} prefirió "${camp(derrota.ganadora).titular}": "${derrota.razon}"`
            : `${fase} con ${Math.round(c.elo)} puntos.`,
        };
      });
      const m = momento(p.negocio);
      const hora = p.investigacion?.horarios[0];
      const cuando = { mañana: "la noche anterior y otra vez a las 6:30 a. m.", tarde: "a eso de las 11 a. m., antes del almuerzo", noche: "a las 5 p. m., antes de la salida del trabajo" };
      const cuandoPublicar = `${hora ? `${hora}. ` : ""}Publica el post ${m ? cuando[m] : "un día antes de tu día más movido"} y repite la historia en tu estado de WhatsApp a la hora de más venta. Los fines de semana, vuelve a compartir el volante.`;
      let riesgos: string[] | undefined;
      if (agencia && p.enjambre?.length) {
        const segs = [...new Set(p.enjambre.map((e) => e.segmento))];
        riesgos = segs.flatMap((s) => {
          const fila = p.enjambre!.filter((e) => e.segmento === s);
          const tot = fila.reduce((a, e) => a + e.votos, 0) || 1;
          const mia = fila.find((e) => e.campana === g.id)?.votos ?? 0;
          const top = [...fila].sort((a, b) => b.votos - a.votos)[0];
          const nombre = segmentosDe(p).find((x) => x.id === s)?.nombre ?? s;
          return top.campana !== g.id
            ? [`En "${nombre}" solo ${Math.round((mia / tot) * 100)}% eligió la ganadora; ahí prefieren "${camp(top.campana).titular}". Conviene una versión para ese público.`]
            : [];
        });
        riesgos.push("Es una prueba previa con compradores simulados, no una predicción de ventas: mide la respuesta real en la primera semana.");
      }
      return { porQueGano, porQuePerdieron, cuandoPublicar, riesgos };
    },
  });
  const ids = new Set(otras.map((c) => c.id));
  return { ...r, porQuePerdieron: r.porQuePerdieron.filter((x) => ids.has(x.campana)) };
}
