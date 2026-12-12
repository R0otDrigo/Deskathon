// Reduce los eventos del stream a lo que pinta el Cuarto de Guerra. Puro: sin React.
import type {
  Agente, Campana, DatosEvento, EnjambreCelda, EstadoPelea, Evento, Formato, Hallazgo, Jurado, Voto,
} from "@/lib/types";

export type IntentoPieza = { intento: number; plantilla?: string; estado: "pendiente" | "aprobada" | "rechazada"; motivo?: string };

export interface EstadoGuerra {
  ultimoId: number;
  estado: EstadoPelea;
  etapa: EstadoPelea;                     // última etapa real (sirve para mostrar dónde se detuvo)
  eventos: Evento[];
  hallazgos: Hallazgo[];
  nivel?: string;
  jurados: Record<string, Jurado>;
  campanas: Record<string, Campana>;
  delta: Record<string, number>;          // último cambio de puntaje por campaña
  votos: Voto[];
  duelo?: DatosEvento["duelo"];
  piezas: Partial<Record<Formato, IntentoPieza[]>>;
  enjambre?: DatosEvento["enjambre.progreso"];
  entrega?: DatosEvento["entrega.lista"];
  error?: { paso: string; reintento: boolean; mensaje: string };
}

export const inicial: EstadoGuerra = {
  ultimoId: 0, estado: "creada", etapa: "creada", eventos: [], hallazgos: [], jurados: {}, campanas: {}, delta: {}, votos: [], piezas: {},
};

export function reducir(s: EstadoGuerra, e: Evento): EstadoGuerra {
  if (e.id <= s.ultimoId) return s; // repetido tras reconectar
  const n: EstadoGuerra = { ...s, ultimoId: e.id, eventos: [...s.eventos, e] };
  const d = e.datos as never;
  switch (e.tipo) {
    case "fase": {
      const { estado } = d as DatosEvento["fase"];
      n.estado = estado;
      if (estado !== "fallida") { n.error = undefined; n.etapa = estado; }
      break;
    }
    case "investigacion.hallazgo": {
      const x = d as DatosEvento["investigacion.hallazgo"];
      n.hallazgos = [...s.hallazgos, x.hallazgo];
      if (x.nivel) n.nivel = x.nivel;
      break;
    }
    case "jurado.creado": {
      const { jurado } = d as DatosEvento["jurado.creado"];
      n.jurados = { ...s.jurados, [jurado.id]: jurado };
      break;
    }
    case "campana.creada":
    case "campana.refinada": {
      const { campana } = d as DatosEvento["campana.creada"];
      const previa = s.campanas[campana.id];
      n.campanas = { ...s.campanas, [campana.id]: { ...previa, ...campana, elo: previa?.elo ?? campana.elo } };
      break;
    }
    case "duelo":
      n.duelo = d as DatosEvento["duelo"];
      break;
    case "voto":
      n.votos = [...s.votos, (d as DatosEvento["voto"]).voto];
      break;
    case "elo.actualizado": {
      const { elos } = d as DatosEvento["elo.actualizado"];
      const campanas = { ...s.campanas };
      const delta = { ...s.delta };
      for (const [id, elo] of Object.entries(elos)) {
        if (!campanas[id]) continue;
        delta[id] = Math.round(elo - campanas[id].elo);
        campanas[id] = { ...campanas[id], elo };
      }
      n.campanas = campanas; n.delta = delta;
      break;
    }
    case "campana.eliminada": {
      const { campana } = d as DatosEvento["campana.eliminada"];
      if (s.campanas[campana]) n.campanas = { ...s.campanas, [campana]: { ...s.campanas[campana], estado: "eliminada" } };
      break;
    }
    case "pieza.renderizada": {
      const x = d as DatosEvento["pieza.renderizada"];
      n.piezas = { ...s.piezas, [x.formato]: upsert(s.piezas[x.formato], { intento: x.intento, plantilla: x.plantilla, estado: "pendiente" }) };
      break;
    }
    case "revisor.aprobada":
    case "revisor.rechazada": {
      const x = d as DatosEvento["revisor.rechazada"];
      const estado = e.tipo === "revisor.aprobada" ? "aprobada" : "rechazada";
      n.piezas = { ...s.piezas, [x.formato]: upsert(s.piezas[x.formato], { intento: x.intento, estado, motivo: x.motivo }) };
      break;
    }
    case "enjambre.progreso":
      n.enjambre = d as DatosEvento["enjambre.progreso"];
      break;
    case "entrega.lista": {
      const x = d as DatosEvento["entrega.lista"];
      n.entrega = x; n.estado = "lista";
      const campanas = { ...s.campanas };
      if (campanas[x.ganadora]) campanas[x.ganadora] = { ...campanas[x.ganadora], estado: "ganadora" };
      n.campanas = campanas;
      break;
    }
    case "error": {
      const x = d as DatosEvento["error"];
      n.error = { ...x, mensaje: e.mensaje };
      break;
    }
  }
  return n;
}

function upsert(lista: IntentoPieza[] = [], p: IntentoPieza): IntentoPieza[] {
  const i = lista.findIndex((x) => x.intento === p.intento);
  if (i < 0) return [...lista, p].sort((a, b) => a.intento - b.intento);
  const copia = [...lista];
  copia[i] = { ...copia[i], ...Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) };
  return copia;
}

export const terminada = (s: EstadoGuerra) => !!s.entrega || s.estado === "lista" || s.estado === "fallida";

/** Orden del tablero: vivas por puntaje, eliminadas abajo. */
export function ordenTablero(s: EstadoGuerra): Campana[] {
  return Object.values(s.campanas).sort((a, b) =>
    (a.estado === "eliminada" ? 1 : 0) - (b.estado === "eliminada" ? 1 : 0) || b.elo - a.elo || a.id.localeCompare(b.id));
}

// ---------- Fases y progreso ----------

export const FASES = [
  { id: "investigar", nombre: "Investigar", estados: ["creada", "investigando"] },
  { id: "jurado", nombre: "Jurado", estados: ["casting"] },
  { id: "crear", nombre: "Crear", estados: ["creando"] },
  { id: "pelear", nombre: "Pelear", estados: ["ronda1", "refinando", "final"] },
  { id: "disenar", nombre: "Diseñar", estados: ["diseñando"] },
  { id: "revisar", nombre: "Revisar", estados: ["revisando"] },
] as const;

export function indiceFase(estado: EstadoPelea): number {
  if (estado === "lista") return FASES.length;
  const i = FASES.findIndex((f) => (f.estados as readonly string[]).includes(estado));
  return i < 0 ? 0 : i;
}

// Peso aproximado de cada fase en segundos (pelea de ~150 s).
const DURACION = [25, 15, 20, 50, 20, 20];

/** 0..1 y segundos que faltan, estimados desde la fase y lo que ya pasó dentro de ella. */
export function progreso(s: EstadoGuerra): { pct: number; faltan: number } {
  if (terminada(s) && s.estado !== "fallida") return { pct: 1, faltan: 0 };
  const i = indiceFase(s.estado);
  const total = DURACION.reduce((a, b) => a + b, 0);
  const hechas = DURACION.slice(0, i).reduce((a, b) => a + b, 0);
  // Dentro de la fase: avanza con lo que ya se ve (votos, piezas…), sin pasar del 90 %.
  const dentro: Record<number, number> = {
    0: s.hallazgos.length / 6, 1: Object.keys(s.jurados).length / 6, 2: Object.keys(s.campanas).length / 6,
    3: s.votos.length / 24, 4: Object.keys(s.piezas).length / 4,
    5: Object.values(s.piezas).filter((p) => p?.at(-1)?.estado === "aprobada").length / 4,
  };
  const enFase = Math.min(0.9, dentro[i] ?? 0) * (DURACION[i] ?? 0);
  const pct = Math.min(0.98, (hechas + enFase) / total);
  return { pct, faltan: Math.max(5, Math.round(total - hechas - enFase)) };
}

// ---------- Personajes ----------

export const PERSONAJES: Record<Agente, { nombre: string; rol: string; color: string; inicial: string }> = {
  orquestador: { nombre: "Don Pulso", rol: "el Director", color: "#e5243f", inicial: "P" },
  investigadora: { nombre: "Invés", rol: "la Investigadora", color: "#14a3a3", inicial: "I" },
  casting: { nombre: "Cata", rol: "la de Casting", color: "#8b5cf6", inicial: "C" },
  creativo: { nombre: "Los Creativos", rol: "", color: "#f08c1a", inicial: "✦" },
  jurado: { nombre: "El Jurado", rol: "", color: "#3b82f6", inicial: "J" },
  refinador: { nombre: "Refi", rol: "el Refinador", color: "#d4a20f", inicial: "R" },
  disenador: { nombre: "Dani", rol: "el Diseñador", color: "#ec4899", inicial: "D" },
  revisor: { nombre: "Revi", rol: "la Revisora", color: "#ef4444", inicial: "✓" },
  reportero: { nombre: "Repo", rol: "el Reportero", color: "#64748b", inicial: "R" },
  enjambre: { nombre: "El Enjambre", rol: "", color: "#eab308", inicial: "◎" },
};

export const ESTILOS: Record<string, string> = { oferta: "Oferta directa", barrio: "De barrio", humor: "Con humor" };

export const FORMATOS: { id: Formato; nombre: string; ancho: number; alto: number }[] = [
  { id: "post", nombre: "Post", ancho: 1080, alto: 1080 },
  { id: "historia", nombre: "Historia", ancho: 1080, alto: 1920 },
  { id: "banner", nombre: "Banner", ancho: 1200, alto: 628 },
  { id: "volante", nombre: "Volante", ancho: 1748, alto: 2480 },
];

export function celdasPorSegmento(celdas: EnjambreCelda[]) {
  const segs = [...new Set(celdas.map((c) => c.segmento))];
  const camps = [...new Set(celdas.map((c) => c.campana))];
  const v = (s: string, c: string) => celdas.find((x) => x.segmento === s && x.campana === c)?.votos ?? 0;
  return { segs, camps, v };
}

/** Quita el "Nombre, el Rol:" del inicio del mensaje: el avatar y el nombre ya lo dicen. */
export const sinPrefijo = (m: string) => m.replace(/^(el|la) Orquestador(a)?:\s*|^[A-ZÁÉÍÓÚ][\wáéíóúñ]+, (el|la|los) [^:]{1,32}:\s*/u, "");
