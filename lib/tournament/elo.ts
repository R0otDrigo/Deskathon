// Puntaje (Elo) en código puro: inicio 1000, K = 32. Sin imports con alias: se prueba con `node --test`.

export const INICIO = 1000;
export const K = 32;

/** Probabilidad esperada de que A le gane a B. */
export function esperado(ra: number, rb: number): number {
  return 1 / (1 + 10 ** ((rb - ra) / 400));
}

/** Devuelve los puntajes nuevos tras un duelo (no muta la entrada). */
export function actualizar(
  elos: Record<string, number>, ganadora: string, perdedora: string, k = K,
): Record<string, number> {
  const rg = elos[ganadora] ?? INICIO;
  const rp = elos[perdedora] ?? INICIO;
  const delta = k * (1 - esperado(rg, rp));
  return { ...elos, [ganadora]: Math.round((rg + delta) * 10) / 10, [perdedora]: Math.round((rp - delta) * 10) / 10 };
}

/** Puntajes desde una lista de duelos en orden. */
export function eloDesdeVotos(
  ids: string[], votos: { a: string; b: string; ganadora: string }[], base?: Record<string, number>,
): Record<string, number> {
  let elos: Record<string, number> = Object.fromEntries(ids.map((id) => [id, base?.[id] ?? INICIO]));
  for (const v of votos) elos = actualizar(elos, v.ganadora, v.ganadora === v.a ? v.b : v.a);
  return elos;
}

/** Ids ordenados de mayor a menor puntaje. */
export function ranking(elos: Record<string, number>): string[] {
  return Object.keys(elos).sort((x, y) => elos[y] - elos[x]);
}
