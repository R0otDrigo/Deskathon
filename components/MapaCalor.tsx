import type { Campana, EnjambreCelda, Segmento } from "@/lib/types";
import { celdasPorSegmento } from "@/components/guerra/estado";

/** Porcentajes enteros que siempre suman 100 (resto mayor), para que ninguna fila diga 101 %. */
export function porcentajes(nums: number[]): number[] {
  const total = nums.reduce((a, b) => a + b, 0);
  if (!total) return nums.map(() => 0);
  const exactos = nums.map((n) => (n * 100) / total);
  const out = exactos.map(Math.floor);
  const orden = exactos.map((e, i) => [e - out[i], i]).sort((a, b) => b[0] - a[0]);
  const faltan = 100 - out.reduce((a, b) => a + b, 0);
  for (let k = 0; k < faltan; k++) out[orden[k][1]]++;
  return out;
}

/** Qué campaña prefiere cada grupo de clientes. Intensidad = parte de los votos del grupo. */
export function MapaCalor({ celdas, segmentos = [], campanas, letra, oscuro = false }: {
  celdas: EnjambreCelda[]; segmentos?: Segmento[]; campanas: Record<string, Campana>;
  letra: (id: string) => string; oscuro?: boolean;
}) {
  const { segs, camps, v } = celdasPorSegmento(celdas);
  if (!segs.length) return null;
  const nombreSeg = (id: string) => segmentos.find((s) => s.id === id)?.nombre ?? id;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-sm">
        <caption className="sr-only">Votos de cada grupo de clientes por campaña</caption>
        <thead>
          <tr>
            <th scope="col" className="sr-only">Grupo</th>
            {camps.map((c) => (
              <th key={c} scope="col" title={campanas[c]?.titular} className={`px-1 pb-1 font-display font-bold ${oscuro ? "text-night-soft" : "text-ink-soft"}`}>
                {letra(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {segs.map((s) => {
            const pcts = porcentajes(camps.map((c) => v(s, c)));
            const max = Math.max(...camps.map((c) => v(s, c)));
            return (
              <tr key={s}>
                <th scope="row" className={`max-w-36 pr-2 text-left font-medium leading-tight ${oscuro ? "text-night-ink" : "text-ink"}`}>{nombreSeg(s)}</th>
                {camps.map((c, i) => {
                  const n = v(s, c);
                  const pct = pcts[i] / 100;
                  return (
                    <td key={c} className="h-11 min-w-11 rounded-lg text-center font-semibold tabular-nums transition-colors duration-500"
                      style={{
                        background: `rgb(255 45 122 / ${0.08 + pct * 0.92})`,
                        color: oscuro && pct <= 0.6 ? "#f1edff" : "#1a1033",
                        outline: n === max && n > 0 ? `3px solid ${oscuro ? "#ffd60a" : "#1a1033"}` : undefined,
                      }}
                      aria-label={`${nombreSeg(s)}, campaña ${letra(c)}: ${n} votos`}>
                      {pcts[i]}%
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
