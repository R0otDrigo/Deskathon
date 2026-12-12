// Duelos y rondas del torneo. El puntaje se calcula en código (elo.ts); los jurados solo eligen.
import { votar } from "../agents/jurado";
import { aviso, barajar, decir, enParalelo, NOMBRE, rng } from "../agents/comun";
import type { Jurado, Pelea, Voto } from "../types";
import { esDemo } from "../llm";
import { actualizar } from "./elo";

export interface Duelo { jurado: Jurado; a: string; b: string }

const pares = (ids: string[]) => ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b] as const));

/** Todos los pares (cada campaña juega ≥ 2 veces), repartidos entre jurados; al menos `min` duelos. */
export function programar(ids: string[], jurados: Jurado[], min: number, semilla: string): Duelo[] {
  const r = rng(semilla);
  const ps = barajar(r, pares(ids));
  const js = barajar(r, jurados);
  const total = Math.max(ps.length, min);
  return Array.from({ length: total }, (_, i) => {
    const [a, b] = ps[i % ps.length];
    // alterna el lado para que A no tenga ventaja
    return { jurado: js[i % js.length], a: i % 2 ? b : a, b: i % 2 ? a : b };
  });
}

/** Corre los duelos en paralelo (máx. 6 a la vez). Actualiza votos y puntajes de la pelea a medida que llegan. */
export async function correrRonda(p: Pelea, ronda: 1 | 3, duelos: Duelo[], sinEvidencia = -1): Promise<void> {
  const camp = (id: string) => p.campanas.find((c) => c.id === id)!;
  await enParalelo(duelos, esDemo() ? 4 : 6, async (d, i) => {
    const A = camp(d.a), B = camp(d.b);
    await decir(p, "jurado", "duelo", `${d.jurado.nombre} compara "${A.titular}" contra "${B.titular}".`,
      { ronda, a: d.a, b: d.b, jurado: d.jurado.id }, 1500, 3200);
    const v = await votar(p, d.jurado, A, B, { sinEvidencia: i === sinEvidencia });
    const ganadora = v.ganadora === "A" ? A : B;
    const perdedora = ganadora === A ? B : A;
    if (!v.evidencia.trim()) {
      await aviso(p, "orquestador",
        `${NOMBRE.orquestador}: el voto de ${d.jurado.nombre} por "${ganadora.titular}" no cuenta porque no citó evidencia.`, 300, 700);
      return;
    }
    const voto: Voto = { ronda, a: d.a, b: d.b, ganadora: ganadora.id, jurado: d.jurado.id, razon: v.razon, evidencia: v.evidencia, segmento: d.jurado.segmento };
    p.votos.push(voto);
    await decir(p, "jurado", "voto", `${d.jurado.nombre} elige "${ganadora.titular}": ${v.razon}`, { voto }, 500, 1000);
    const elos = actualizar(Object.fromEntries(p.campanas.map((c) => [c.id, c.elo])), ganadora.id, perdedora.id);
    for (const c of p.campanas) c.elo = elos[c.id];
    await decir(p, "orquestador", "elo.actualizado",
      `Puntaje: "${ganadora.titular}" sube a ${Math.round(elos[ganadora.id])}, "${perdedora.titular}" baja a ${Math.round(elos[perdedora.id])}.`,
      { elos }, 300, 600);
  });
}
