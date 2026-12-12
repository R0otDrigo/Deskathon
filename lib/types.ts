// Contratos compartidos de Pulso. La interfaz se dibuja solo con Evento[]; Pelea guarda el estado final.

export type Plan = "negocio" | "empresa" | "agencia";

export type EstadoPelea =
  | "creada" | "investigando" | "casting" | "creando" | "ronda1"
  | "refinando" | "final" | "diseñando" | "revisando" | "lista" | "fallida";

export type Objetivo = "mas_clientes" | "lanzar_producto" | "promocion";

export interface Negocio {
  nombre: string;      // nombre del negocio, lo escribe el dueño
  rubro: string;       // "Jugos", "Café", "Ropa"...
  producto: string;    // "Jugo de papaya"
  precio: string;      // "S/ 6" tal como lo dio el dueño; nunca sale de un modelo
  distrito: string;    // "Comas"
  objetivo: Objetivo;
  nota?: string;       // texto libre (transcripción de la nota de voz)
}

export interface Segmento { id: string; nombre: string; peso: number /* 0..1 */ }

export interface Marca {
  logo?: string;       // data URL
  colores: string[];   // hex, 2 o 3
}

export interface Fuente { titulo: string; url: string }

export interface Hallazgo { texto: string; fuente?: Fuente }

export interface Investigacion {
  nivel: "distrito" | "ciudad" | "rubro";  // si no hubo datos del distrito, sube y lo marca
  competidores: string[];
  precios: string[];
  resenas: string[];
  lenguajeLocal: string[];
  horarios: string[];
  hallazgos: Hallazgo[];                   // 3 a 8, con fuente
}

export interface Jurado {
  id: string;
  nombre: string;
  edad: number;
  distrito: string;
  perfil: string;
  valora: string;
  rechaza: string;
  evidencia: Hallazgo;   // cita de la investigación
  segmento?: string;     // id de Segmento
  color: string;         // para el avatar
}

export type Estilo = "oferta" | "barrio" | "humor";

export type EstadoCampana = "viva" | "eliminada" | "finalista" | "ganadora";

export interface Campana {
  id: string;            // "c1".."c6"
  creativo: string;      // nombre del creativo
  estilo: Estilo;
  concepto: string;
  titular: string;       // máx 8 palabras
  copy: string;          // máx 40 palabras
  cta: string;           // llamado a la acción
  visual: string;        // dirección visual
  elo: number;
  estado: EstadoCampana;
  cambios?: string[];    // lo que cambió el Refinador
}

export interface Voto {
  ronda: 1 | 3;
  a: string;             // id campaña
  b: string;
  ganadora: string;
  jurado: string;        // id jurado
  razon: string;         // máx 25 palabras, primera persona
  evidencia: string;
  segmento?: string;
}

export type Formato = "post" | "historia" | "banner" | "volante";

export interface Pieza {
  formato: Formato;
  plantilla: string;     // id de plantilla elegida
  intento: number;       // 1..3
  estado: "pendiente" | "aprobada" | "rechazada";
  motivo?: string;
}

export interface EnjambreCelda { segmento: string; campana: string; votos: number }

export interface Reporte {
  porQueGano: string;
  porQuePerdieron: { campana: string; motivo: string }[];
  cuandoPublicar: string;
  riesgos?: string[];
}

export interface Pelea {
  id: string;
  plan: Plan;
  estado: EstadoPelea;
  pasoFallido?: string;
  creada: string;        // ISO
  foto: string;          // data URL (ya recortada en el navegador si se pudo)
  fotoRecortada: boolean;
  negocio: Negocio;
  marca?: Marca;
  segmentos?: Segmento[];
  brief?: string;
  investigacion?: Investigacion;
  jurados: Jurado[];
  campanas: Campana[];
  votos: Voto[];
  piezas: Pieza[];
  ganadora?: string;     // id campaña
  alternativa?: string;
  enjambre?: EnjambreCelda[];
  ganadoraPorSegmento?: Record<string, string>;
  reporte?: Reporte;
}

export type Agente =
  | "orquestador" | "investigadora" | "casting" | "creativo" | "jurado"
  | "refinador" | "disenador" | "revisor" | "reportero" | "enjambre";

export type TipoEvento =
  | "fase" | "investigacion.hallazgo" | "jurado.creado" | "campana.creada"
  | "duelo" | "voto" | "elo.actualizado" | "campana.eliminada" | "campana.refinada"
  | "pieza.renderizada" | "revisor.aprobada" | "revisor.rechazada"
  | "enjambre.progreso" | "entrega.lista" | "error";

export interface Evento {
  id: number;            // orden dentro de la pelea, desde 1
  pelea: string;
  hora: string;          // ISO
  agente: Agente;
  tipo: TipoEvento;
  mensaje: string;       // corto, español peruano, para la línea de tiempo
  datos?: unknown;       // ver DatosEvento
}

// Forma de `datos` por tipo (la UI hace cast con esto)
export interface DatosEvento {
  fase: { estado: EstadoPelea };
  "investigacion.hallazgo": { hallazgo: Hallazgo; nivel?: Investigacion["nivel"] };
  "jurado.creado": { jurado: Jurado };
  "campana.creada": { campana: Campana };
  duelo: { ronda: 1 | 3; a: string; b: string; jurado: string };
  voto: { voto: Voto };
  "elo.actualizado": { elos: Record<string, number> };
  "campana.eliminada": { campana: string };
  "campana.refinada": { campana: Campana };
  "pieza.renderizada": { formato: Formato; intento: number; plantilla: string };
  "revisor.aprobada": { formato: Formato; intento: number };
  "revisor.rechazada": { formato: Formato; intento: number; motivo: string };
  "enjambre.progreso": { evaluados: number; total: number; celdas: EnjambreCelda[] };
  "entrega.lista": { ganadora: string; alternativa?: string };
  error: { paso: string; reintento: boolean };
}
