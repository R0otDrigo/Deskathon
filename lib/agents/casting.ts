// Cata, la de Casting: arma el jurado de compradores sintéticos a partir de la investigación.
import { z } from "zod";
import { llmJson } from "../llm";
import type { Investigacion, Jurado, Pelea, Segmento } from "../types";
import {
  APELLIDOS, aviso, barajar, COLORES, ctxInvestigacion, ctxNegocio, decir, DISTRITOS, elegir, NOMBRE, NOMBRES_F, NOMBRES_M,
  rng, rubroDe, segmentosDe, type Rubro,
} from "./comun";

const esquema = (n: number, maxEv: number) => z.object({
  jurados: z.array(z.object({
    nombre: z.string().min(3).max(40),
    edad: z.number().int().min(16).max(85),
    distrito: z.string().min(3).max(40),
    perfil: z.string().min(5).max(160),
    valora: z.string().min(3).max(120),
    rechaza: z.string().min(3).max(120),
    evidencia: z.number().int().min(0).max(maxEv),
  })).length(n),
});

type Crudo = z.infer<ReturnType<typeof esquema>>["jurados"][number];

function basesParaSegmento(R: Rubro, seg?: Segmento) {
  if (!seg) return R.perfiles;
  const s = seg.nombre.toLowerCase();
  const f = /joven|estudiant|universit|chic|adolesc|gen z|centennial/.test(s) ? (b: Rubro["perfiles"][number]) => b.edad[1] <= 34
    : /mam|pap|famil|hogar|padre|madre/.test(s) ? (b: Rubro["perfiles"][number]) => /mamá|papá|familia|señora|abuel|vecina/i.test(b.perfil)
    : /trabaj|oficin|ejecut|profesional|chamba|paso/.test(s) ? (b: Rubro["perfiles"][number]) => /trabaj|oficin|obrero|taxi|freelanc|repart|chamba/i.test(b.perfil)
    : /mayor|jubil|tercera/.test(s) ? (b: Rubro["perfiles"][number]) => b.edad[0] >= 50
    : null;
  const filtrados = f ? R.perfiles.filter(f) : [];
  return filtrados.length ? filtrados : R.perfiles;
}

/** Primero los perfiles que encajan con el segmento; si faltan, otros distintos (no repetir el mismo). */
function basesOrdenadas(r: () => number, R: Rubro, seg?: Segmento) {
  const si = basesParaSegmento(R, seg);
  return [...barajar(r, si), ...barajar(r, R.perfiles.filter((b) => !si.includes(b)))];
}

function demoJurados(p: Pelea, inv: Investigacion, n: number, seg: Segmento | undefined, sal: string): { jurados: Crudo[] } {
  const R = rubroDe(p.negocio);
  const r = rng(p.id, p.negocio.distrito, p.negocio.producto, sal);
  const bases = basesOrdenadas(r, R, seg);
  const usados = new Set<string>();
  return {
    jurados: Array.from({ length: n }, (_, i) => {
      const b = bases[i % bases.length];
      let nombre = "";
      do nombre = `${elegir(r, b.f ? NOMBRES_F : NOMBRES_M)} ${elegir(r, APELLIDOS)}`; while (usados.has(nombre));
      usados.add(nombre);
      return {
        nombre,
        edad: b.edad[0] + Math.floor(r() * (b.edad[1] - b.edad[0] + 1)),
        distrito: r() < 0.6 ? p.negocio.distrito : elegir(r, DISTRITOS),
        perfil: b.perfil, valora: b.valora, rechaza: b.rechaza,
        evidencia: (i + Math.floor(r() * inv.hallazgos.length)) % inv.hallazgos.length,
      };
    }),
  };
}

async function castSegmento(p: Pelea, inv: Investigacion, n: number, seg: Segmento | undefined, sal: string): Promise<Crudo[]> {
  const r = await llmJson({
    schema: esquema(n, inv.hallazgos.length - 1),
    temperature: 0.7,
    system: `Eres Cata, la de Casting. Armas compradores sintéticos realistas del Perú para probar campañas de negocios pequeños. Español peruano natural.`,
    user: `${ctxNegocio(p)}

Investigación (cada dato con su número):
${ctxInvestigacion(inv)}

Crea ${n} compradores distintos entre sí${seg ? ` del segmento "${seg.nombre}"` : ""} que de verdad comprarían (o no) en este negocio. Nombres y apellidos peruanos realistas, distritos reales de Lima (la mayoría de ${p.negocio.distrito} o cerca). "perfil" en una frase (quién es y cómo compra), "valora" y "rechaza" concretos. "evidencia" es el número del dato de la investigación que explica a este comprador; usa datos distintos cuando se pueda.
Responde solo con JSON con este esquema exacto:
{"jurados":[{"nombre":string,"edad":number,"distrito":string,"perfil":string,"valora":string,"rechaza":string,"evidencia":number}]}`,
    demo: () => demoJurados(p, inv, n, seg, sal),
  });
  return r.jurados;
}

/** Reparte n jurados por peso de segmento (mínimo 1 por segmento). */
export function repartir(segs: Segmento[], n: number): number[] {
  const tot = segs.reduce((a, s) => a + (s.peso || 0), 0) || segs.length;
  const crudo = segs.map((s) => ((s.peso || 0) || tot / segs.length) / tot * n);
  const cuotas = crudo.map((c) => Math.max(1, Math.floor(c)));
  while (cuotas.reduce((a, b) => a + b, 0) < n) {
    const i = crudo.map((c, k) => c - cuotas[k]).reduce((m, v, k, arr) => (v > arr[m] ? k : m), 0);
    cuotas[i]++;
  }
  while (cuotas.reduce((a, b) => a + b, 0) > n) cuotas[cuotas.indexOf(Math.max(...cuotas))]--;
  return cuotas;
}

export interface Casting { jurados: Jurado[]; arquetipos: Jurado[] }

export async function castear(p: Pelea, inv: Investigacion): Promise<Casting> {
  const quien = NOMBRE.casting;
  let k = 0;
  const armar = (c: Crudo, seg?: Segmento): Jurado => {
    k++;
    return {
      id: `j${k}`, nombre: c.nombre, edad: c.edad, distrito: c.distrito, perfil: c.perfil, valora: c.valora, rechaza: c.rechaza,
      evidencia: inv.hallazgos[c.evidencia] ?? inv.hallazgos[k % inv.hallazgos.length],
      segmento: seg?.id, color: COLORES[(k - 1) % COLORES.length],
    };
  };

  let jurados: Jurado[] = [];
  let arquetipos: Jurado[] = [];

  if (p.plan === "negocio") {
    await aviso(p, "casting", `${quien}: con lo que encontró Invés armo 5 compradores de ${p.negocio.distrito}.`);
    jurados = (await castSegmento(p, inv, 5, undefined, "n")).map((c) => armar(c));
  } else {
    const segs = segmentosDe(p);
    if (p.plan === "empresa") {
      const cuotas = repartir(segs, 8);
      await aviso(p, "casting", `${quien}: armo 8 compradores repartidos en ${segs.length} grupos de clientes: ${segs.map((s, i) => `${cuotas[i]} de "${s.nombre}"`).join(", ")}.`);
      const por = await Promise.all(segs.map((s, i) => castSegmento(p, inv, cuotas[i], s, s.id)));
      jurados = por.flatMap((cs, i) => cs.map((c) => armar(c, segs[i])));
    } else {
      await aviso(p, "casting", `${quien}: armo 6 compradores tipo por cada grupo de clientes; de ellos saldrán los 200 del enjambre.`);
      const por = await Promise.all(segs.map((s) => castSegmento(p, inv, 6, s, s.id)));
      arquetipos = por.flatMap((cs, i) => cs.map((c) => armar(c, segs[i])));
      // El jurado de los duelos: hasta 8 arquetipos, alternando segmentos.
      const filas = segs.map((s) => arquetipos.filter((a) => a.segmento === s.id));
      for (let i = 0; jurados.length < Math.min(8, arquetipos.length); i++) for (const f of filas) if (f[i] && jurados.length < 8) jurados.push(f[i]);
    }
  }

  for (const j of jurados) {
    const seg = p.segmentos?.find((s) => s.id === j.segmento) ?? (j.segmento ? segmentosDe(p).find((s) => s.id === j.segmento) : undefined);
    await decir(p, "casting", "jurado.creado",
      `${quien}: ${j.nombre}, ${j.edad} años, de ${j.distrito}${seg ? ` (${seg.nombre})` : ""}. ${j.perfil}. Le importa ${j.valora}.`,
      { jurado: j }, 600, 1100);
  }
  if (arquetipos.length) {
    await aviso(p, "casting", `${quien}: listos ${arquetipos.length} compradores tipo; ${jurados.length} de ellos también votan en los duelos.`);
  }
  return { jurados, arquetipos };
}
