// El Orquestador: máquina de estados de la pelea. No llama a modelos; reparte el trabajo, guarda y reintenta.
import { castear } from "./agents/casting";
import { aviso, CREATIVO, decir, ESTILOS, NOMBRE, pausa, segmentosDe } from "./agents/comun";
import { crearCampanas, parecido } from "./agents/creativos";
import { disenar, elegirPlantilla, FORMATOS, NOMBRE_FORMATO } from "./agents/disenador";
import { correrEnjambre } from "./agents/enjambre";
import { investigar } from "./agents/investigadora";
import { refinar } from "./agents/refinador";
import { reportar } from "./agents/reportero";
import { revisar } from "./agents/revisor";
import { emit } from "./events";
import { esDemo } from "./llm";
import { getPelea, savePelea } from "./store";
import { eloDesdeVotos, ranking } from "./tournament/elo";
import { correrRonda, programar } from "./tournament/torneo";
import type { Campana, EstadoPelea, Formato, Investigacion, Jurado, Pelea, Pieza } from "./types";

const corriendo = new Set<string>();
export const estaCorriendo = (id: string) => corriendo.has(id);

class Detenida extends Error {}

const MENSAJE_FASE: Partial<Record<EstadoPelea, (p: Pelea) => string>> = {
  investigando: (p) => `${NOMBRE.orquestador}: arranca la pelea. Invés sale a investigar ${p.negocio.rubro.toLowerCase()} en ${p.negocio.distrito}.`,
  casting: () => `${NOMBRE.orquestador}: con los datos listos, Cata arma el jurado.`,
  creando: () => `${NOMBRE.orquestador}: Óscar, Rocío y Memo proponen 2 campañas cada uno.`,
  ronda1: (p) => `${NOMBRE.orquestador}: ¡empieza la ronda 1! Las 6 campañas pelean de dos en dos frente a ${p.jurados.length} jurados.`,
  refinando: () => `${NOMBRE.orquestador}: quedan 3 finalistas. Refi las mejora con lo que dijo el jurado.`,
  final: (p) => `${NOMBRE.orquestador}: ¡la final!${p.plan === "agencia" ? " Primero opina el enjambre de 200 compradores, luego" : ""} nuevos duelos entre las 3 finalistas.`,
  diseñando: (p) => `${NOMBRE.orquestador}: ganó "${p.campanas.find((c) => c.id === p.ganadora)?.titular}". Dani arma las 4 piezas.`,
  revisando: () => `${NOMBRE.orquestador}: Revi revisa cada pieza antes de entregarla.`,
  lista: () => `${NOMBRE.orquestador}: ¡listo! Todo pasó la revisión.`,
  fallida: () => `${NOMBRE.orquestador}: la pelea se detuvo. Puedes reintentarla.`,
};

export async function correrPelea(id: string): Promise<void> {
  if (corriendo.has(id)) return;
  const p = await getPelea(id);
  if (!p) return;
  corriendo.add(id);
  try {
    await orquestar(p);
  } catch (e) {
    if (!(e instanceof Detenida)) console.error("[orquestador]", id, e);
  } finally {
    corriendo.delete(id);
  }
}

async function orquestar(p: Pelea) {
  // Reinicio limpio (también sirve para el botón de reintentar).
  Object.assign(p, {
    estado: "creada", pasoFallido: undefined, investigacion: undefined, jurados: [], campanas: [], votos: [], piezas: [],
    ganadora: undefined, alternativa: undefined, enjambre: undefined, ganadoraPorSegmento: undefined, reporte: undefined,
  } satisfies Partial<Pelea>);
  await savePelea(p);

  let inv!: Investigacion;
  let arquetipos: Jurado[] = [];
  let plantilla = "base";
  const pngs = new Map<Formato, Buffer>();

  const fase = async (estado: EstadoPelea) => {
    p.estado = estado;
    await savePelea(p);
    await emit(p.id, "orquestador", "fase", MENSAJE_FASE[estado]?.(p) ?? estado, { estado });
  };

  /** Corre un paso; si falla lo reintenta una vez (visible); si vuelve a fallar, la pelea queda fallida. */
  const paso = async (estado: EstadoPelea | null, nombre: string, fn: () => Promise<void>) => {
    if (estado) await fase(estado);
    const antes = structuredClone(p);
    try {
      await fn();
    } catch (e1) {
      console.error(`[orquestador] ${p.id} falló "${nombre}":`, e1);
      await emit(p.id, "orquestador", "error", `${NOMBRE.orquestador}: algo falló al ${nombre}. Lo intento otra vez.`, { paso: nombre, reintento: true });
      Object.assign(p, structuredClone(antes));
      try {
        await fn();
      } catch (e2) {
        console.error(`[orquestador] ${p.id} falló otra vez "${nombre}":`, e2);
        await emit(p.id, "orquestador", "error", `${NOMBRE.orquestador}: no pudimos ${nombre}. Toca "Reintentar" para empezar de nuevo.`, { paso: nombre, reintento: false });
        p.pasoFallido = estado ?? p.estado;
        await fase("fallida");
        throw new Detenida();
      }
    }
    await savePelea(p);
  };

  await paso("investigando", "investigar el barrio", async () => {
    inv = await investigar(p);
    p.investigacion = inv;
  });

  await paso("casting", "armar el jurado", async () => {
    const r = await castear(p, inv);
    p.jurados = r.jurados;
    arquetipos = r.arquetipos;
  });

  await paso("creando", "crear las campañas", async () => {
    const porEstilo = await Promise.all(ESTILOS.map(async (estilo, k) => {
      await pausa(800 + k * 900, 1800 + k * 900); // en demo: cada creativo "piensa" a su ritmo
      const ps = await crearCampanas(p, inv, estilo, 2);
      const cs: Campana[] = ps.map((x, i) => ({ ...x, id: `c${k * 2 + i + 1}`, creativo: CREATIVO[estilo].nombre, estilo, elo: 1000, estado: "viva" }));
      for (const c of cs) {
        await decir(p, "creativo", "campana.creada", `${CREATIVO[estilo].largo}: "${c.titular}". ${c.concepto}.`, { campana: c }, 700, 1500);
      }
      return cs;
    }));
    p.campanas = porEstilo.flat();
    // Si dos campañas se parecen mucho, el Orquestador pide otra (máx. 2 veces).
    let pedidas = 0;
    for (let i = 0; i < p.campanas.length && pedidas < 2; i++) {
      for (let j = i + 1; j < p.campanas.length && pedidas < 2; j++) {
        const a = p.campanas[i], b = p.campanas[j];
        if (parecido(a.titular, b.titular) < 0.7) continue;
        pedidas++;
        const yo = CREATIVO[b.estilo];
        await aviso(p, "orquestador", `${NOMBRE.orquestador}: "${a.titular}" y "${b.titular}" se parecen mucho. Le pido otra a ${yo.nombre}.`);
        const [nueva] = await crearCampanas(p, inv, b.estilo, 1, p.campanas.map((c) => c.titular), `otra${pedidas}`);
        p.campanas[j] = { ...b, ...nueva };
        await decir(p, "creativo", "campana.creada", `${yo.largo}: cambio por "${nueva.titular}". ${nueva.concepto}.`, { campana: p.campanas[j] });
      }
    }
  });

  await paso("ronda1", "jugar la ronda 1", async () => {
    const duelos = programar(p.campanas.map((c) => c.id), p.jurados, p.jurados.length * 2, `${p.id}-r1`);
    await correrRonda(p, 1, duelos, esDemo() ? 3 : -1);
    const orden = ranking(Object.fromEntries(p.campanas.map((c) => [c.id, c.elo])));
    for (const id of orden.slice(-3).reverse()) {
      const c = p.campanas.find((x) => x.id === id)!;
      c.estado = "eliminada";
      await decir(p, "orquestador", "campana.eliminada", `${NOMBRE.orquestador}: "${c.titular}" queda fuera con ${Math.round(c.elo)} puntos.`, { campana: c.id }, 900, 1500);
    }
    for (const c of p.campanas) if (c.estado === "viva") c.estado = "finalista";
  });

  await paso("refinando", "refinar las finalistas", async () => {
    const finalistas = p.campanas.filter((c) => c.estado === "finalista");
    await Promise.all(finalistas.map(async (c, i) => {
      await pausa(400, 2200);
      const r = await refinar(p, c, p.votos, p.jurados);
      // El cambio que se anuncia va primero: es el que muestra la tarjeta (así no se repite el mismo en las 3).
      const k = i % r.cambios.length;
      const cambios = [...r.cambios.slice(k), ...r.cambios.slice(0, k)];
      Object.assign(c, { concepto: r.concepto, titular: r.titular, copy: r.copy, cta: r.cta, visual: r.visual, cambios });
      await decir(p, "refinador", "campana.refinada", `${NOMBRE.refinador}: mejoré "${c.titular}". ${cambios[0]}`, { campana: { ...c } }, 800, 1600);
    }));
  });

  await paso("final", "jugar la final", async () => {
    const finalistas = p.campanas.filter((c) => c.estado === "finalista");
    if (p.plan === "agencia") {
      p.enjambre = await correrEnjambre(p, arquetipos, finalistas);
      // El enjambre también suma al puntaje: cada finalista gana o pierde según su parte de los votos.
      const tot = p.enjambre.reduce((a, e) => a + e.votos, 0) || 1;
      const cambios = finalistas.map((c) => {
        const parte = p.enjambre!.filter((e) => e.campana === c.id).reduce((a, e) => a + e.votos, 0) / tot;
        const d = Math.round((parte - 1 / finalistas.length) * 150);
        c.elo = Math.round((c.elo + d) * 10) / 10;
        return `"${c.titular}" ${d >= 0 ? "+" : ""}${d}`;
      });
      await decir(p, "enjambre", "elo.actualizado", `El enjambre mueve el puntaje: ${cambios.join(", ")}.`,
        { elos: Object.fromEntries(p.campanas.map((c) => [c.id, c.elo])) }, 600, 1200);
    }
    const duelos = programar(finalistas.map((c) => c.id), p.jurados, Math.max(6, p.jurados.length), `${p.id}-final`);
    await correrRonda(p, 3, duelos);
    const [g, alt] = ranking(Object.fromEntries(finalistas.map((c) => [c.id, c.elo])));
    p.ganadora = g;
    p.alternativa = alt;
    const G = p.campanas.find((c) => c.id === g)!;
    G.estado = "ganadora";
    const A = p.campanas.find((c) => c.id === alt)!;
    await aviso(p, "orquestador", `${NOMBRE.orquestador}: gana "${G.titular}" con ${Math.round(G.elo)} puntos. Queda de alternativa "${A.titular}" (${Math.round(A.elo)}).`, 600, 1200);

    if (p.plan !== "negocio") {
      const segs = segmentosDe(p);
      const porSeg: Record<string, string> = {};
      for (const s of segs) {
        if (p.plan === "agencia" && p.enjambre) {
          const fila = p.enjambre.filter((e) => e.segmento === s.id).sort((a, b) => b.votos - a.votos);
          if (fila[0]) porSeg[s.id] = fila[0].campana;
        } else {
          const vs = p.votos.filter((v) => v.segmento === s.id);
          if (!vs.length) continue;
          const elos = eloDesdeVotos(p.campanas.map((c) => c.id), vs);
          porSeg[s.id] = ranking(elos).find((id) => finalistas.some((c) => c.id === id))!;
        }
      }
      p.ganadoraPorSegmento = porSeg;
      const txt = segs.filter((s) => porSeg[s.id]).map((s) => `${s.nombre}: "${p.campanas.find((c) => c.id === porSeg[s.id])?.titular}"`).join(" · ");
      if (txt) await aviso(p, "orquestador", `${NOMBRE.orquestador}: la preferida por grupo de clientes → ${txt}.`, 500, 1000);
    }
  });

  const G = () => p.campanas.find((c) => c.id === p.ganadora)!;

  await paso("diseñando", "diseñar las piezas", async () => {
    plantilla = await elegirPlantilla(p, G());
    p.piezas = FORMATOS.map((formato): Pieza => ({ formato, plantilla, intento: 1, estado: "pendiente" }));
    await Promise.all(FORMATOS.map(async (f) => pngs.set(f, await disenar(p, G(), f, plantilla, 1))));
  });

  await paso("revisando", "revisar las piezas", async () => {
    for (const pz of p.piezas) {
      if (pz.estado === "aprobada") continue;
      Object.assign(pz, { intento: 1, estado: "pendiente", motivo: undefined });
    }
    await Promise.all(p.piezas.map(async (pz) => {
      let png = pngs.get(pz.formato) ?? (await disenar(p, G(), pz.formato, plantilla, pz.intento));
      for (;;) {
        const r = await revisar(p, G(), pz.formato, plantilla, pz.intento, png);
        if (r.aprobada) { pz.estado = "aprobada"; pz.motivo = r.motivo; return; }
        pz.estado = "rechazada";
        pz.motivo = r.motivo;
        pz.intento++;
        await aviso(p, "disenador", `${NOMBRE.disenador}: entendido, corrijo ${NOMBRE_FORMATO[pz.formato]}.`, 300, 700);
        png = await disenar(p, G(), pz.formato, plantilla, pz.intento);
        pngs.set(pz.formato, png);
        pz.estado = "pendiente";
      }
    }));
  });

  await paso(null, "escribir el reporte", async () => {
    await aviso(p, "reportero", `${NOMBRE.reportero}: reviso todos los votos para explicar por qué ganó.`);
    p.reporte = await reportar(p);
    await aviso(p, "reportero", `${NOMBRE.reportero}: ${p.reporte.porQueGano.split(/(?<=[.!?])\s/)[0]}`, 400, 900);
  });

  await fase("lista");
  await emit(p.id, "orquestador", "entrega.lista",
    `${NOMBRE.orquestador}: tu campaña "${G().titular}" está lista con sus 4 piezas para descargar.`,
    { ganadora: p.ganadora!, alternativa: p.alternativa });
}
