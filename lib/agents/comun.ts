// Utilidades compartidas por los agentes: nombres, pausas del modo demo, validaciones y datos de rubro.
import { emit } from "../events";
import { esDemo } from "../llm";
import type { Agente, DatosEvento, Estilo, Investigacion, Negocio, Pelea, Segmento, TipoEvento } from "../types";

export const NOMBRE = {
  orquestador: "el Orquestador",
  investigadora: "Invés, la Investigadora",
  casting: "Cata, la de Casting",
  refinador: "Refi, el Refinador",
  disenador: "Dani, el Diseñador",
  revisor: "Revi, la Revisora",
  reportero: "Repo, el Reportero",
};

export const CREATIVO: Record<Estilo, { nombre: string; largo: string; estilo: string }> = {
  oferta: { nombre: "Óscar", largo: "Óscar, el de Oferta directa", estilo: "Oferta directa" },
  barrio: { nombre: "Rocío", largo: "Rocío, la Emocional de barrio", estilo: "Emocional de barrio" },
  humor: { nombre: "Memo", largo: "Memo, el de Humor y tendencia", estilo: "Humor o tendencia" },
};

export const ESTILOS: Estilo[] = ["oferta", "barrio", "humor"];

// ---------- azar con semilla (el modo demo varía según el negocio, pero es repetible) ----------
export function rng(...partes: (string | number)[]): () => number {
  let h = 2166136261;
  for (const ch of partes.join("|")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const elegir = <T,>(r: () => number, arr: T[]): T => arr[Math.floor(r() * arr.length)];
export function barajar<T>(r: () => number, arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- tiempo ----------
export const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Solo en modo demo: pausa corta para que el Cuarto de Guerra se vea vivo. */
export function pausa(min = 150, max = 700) {
  return esDemo() ? dormir(min + Math.random() * (max - min)) : Promise.resolve();
}
const colas = new Map<string, Promise<unknown>>();
/** Emite y, en demo, respira un poco. */
export async function decir<T extends TipoEvento>(
  p: Pelea, agente: Agente, tipo: T, mensaje: string, datos?: DatosEvento[T], min?: number, max?: number,
) {
  // En cola por pelea: así los ids quedan en el mismo orden en que los agentes hablan (los puntajes no retroceden).
  const sig = (colas.get(p.id) ?? Promise.resolve()).catch(() => {}).then(() => emit(p.id, agente, tipo, mensaje, datos));
  colas.set(p.id, sig);
  const e = await sig;
  await pausa(min, max);
  return e;
}

/** Aviso de proceso (no es un dato): va como evento de fase con la fase actual, para la línea de tiempo. */
export const aviso = (p: Pelea, agente: Agente, mensaje: string, min?: number, max?: number) =>
  decir(p, agente, "fase", mensaje, { estado: p.estado }, min, max);

/** Corre fn sobre items con un máximo de n a la vez. */
export async function enParalelo<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let sig = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (sig < items.length) { const i = sig++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

// ---------- texto ----------
export const palabras = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
export const recortar = (s: string, n: number) => s.trim().split(/\s+/).slice(0, n).join(" ");
const num = (s: string) => s.replace(",", ".").replace(/\.0+$/, "");

/** Precios en el texto que NO son el del dueño ("S/ 5", "5 soles"). */
export function preciosAjenos(texto: string, precioDueno: string): string[] {
  const propio = /(\d+(?:[.,]\d+)?)/.exec(precioDueno)?.[1];
  const hallados = [...texto.matchAll(/S\/\.?\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*soles/gi)];
  return hallados.filter((m) => !propio || num(m[1] ?? m[2]) !== num(propio)).map((m) => m[0]);
}
/** Promos que el dueño no dio (2x1, %, gratis, descuento...). */
export function promosAjenas(texto: string, n: Negocio): string[] {
  const dueno = `${n.nota ?? ""} ${n.precio}`.toLowerCase();
  const pats = [/\b\d+\s*x\s*\d+\b/i, /\d+\s*%/, /\bgratis\b/i, /\bdescuento\b/i, /\boferta\b.*\bhasta\b/i, /\bregalo\b/i, /\bdelivery gratis\b/i];
  return pats.map((p) => p.exec(texto)?.[0]).filter((m): m is string => !!m && !dueno.includes(m.toLowerCase()));
}

/** Reglas de una campaña: titular ≤ 8 palabras, copy ≤ 40, sin precios ni promos inventadas. null = ok. */
export function problemaCampana(c: { titular: string; copy: string; cta: string }, n: Negocio): string | null {
  if (palabras(c.titular) > 8) return `El titular "${c.titular}" tiene más de 8 palabras.`;
  if (palabras(c.copy) > 40) return `El copy tiene ${palabras(c.copy)} palabras; máximo 40.`;
  const todo = `${c.titular} ${c.copy} ${c.cta}`;
  const p = preciosAjenos(todo, n.precio);
  if (p.length) return `Menciona un precio que el dueño no dio (${p.join(", ")}). El único precio es ${n.precio}, o mejor no pongas precio.`;
  const pr = promosAjenas(todo, n);
  if (pr.length) return `Inventa una promoción que el dueño no dio (${pr.join(", ")}).`;
  return null;
}

/** Limpia precios/promos ajenos si el modelo insiste (última defensa, en código). */
export function limpiar(s: string, n: Negocio): string {
  let t = s;
  for (const m of preciosAjenos(t, n.precio)) t = t.replace(m, n.precio);
  for (const m of promosAjenas(t, n)) t = t.replace(m, "");
  return t.replace(/\s{2,}/g, " ").replace(/\s+([.,!?])/g, "$1").trim();
}

export const OBJETIVO: Record<Negocio["objetivo"], string> = {
  mas_clientes: "conseguir más clientes",
  lanzar_producto: "lanzar un producto nuevo",
  promocion: "mover una promoción",
};

/** Momento del día que pide el dueño (de su nota), si lo dijo. */
export function momento(n: Negocio): "mañana" | "tarde" | "noche" | null {
  const t = (n.nota ?? "").toLowerCase();
  if (/mañana|desayun|tempran/.test(t)) return "mañana";
  if (/tarde|lonche|salida del cole|almuerz/.test(t)) return "tarde";
  if (/noche|cena/.test(t)) return "noche";
  return null;
}

export function ctxNegocio(p: Pelea): string {
  const n = p.negocio;
  return [
    `Negocio: ${n.nombre} (rubro: ${n.rubro}).`,
    `Producto: ${n.producto}. Precio que dio el dueño: ${n.precio}.`,
    `Distrito: ${n.distrito}. Objetivo: ${OBJETIVO[n.objetivo]}.`,
    n.nota ? `Lo que dijo el dueño: "${n.nota}".` : "",
    p.brief ? `Brief del cliente: ${p.brief}` : "",
    p.segmentos?.length ? `Segmentos: ${p.segmentos.map((s) => `${s.id}=${s.nombre}`).join(", ")}.` : "",
  ].filter(Boolean).join("\n");
}

export function ctxInvestigacion(inv: Investigacion): string {
  return inv.hallazgos.map((h, i) => `[${i}] ${h.texto}${h.fuente ? ` (fuente: ${h.fuente.url})` : ""}`).join("\n");
}

export function segmentosDe(p: Pelea): Segmento[] {
  if (p.segmentos?.length) return p.segmentos;
  return [
    { id: "s1", nombre: "Jóvenes de 18 a 25", peso: 0.34 },
    { id: "s2", nombre: "Mamás y papás de familia", peso: 0.33 },
    { id: "s3", nombre: "Trabajadores de paso", peso: 0.33 },
  ];
}

// ---------- datos peruanos ----------
export const NOMBRES_F = ["Rosa", "Carmen", "Milagros", "Yesenia", "Lucía", "Gladys", "Fiorella", "Katherine", "Maribel", "Sandra", "Doris", "Jazmín", "Pilar", "Nancy", "Brenda", "Elena", "Flor", "Karina", "Silvia", "Ana Lucía"];
export const NOMBRES_M = ["Jorge", "Luis", "Carlos", "Wilmer", "Diego", "Renzo", "Julio", "Percy", "Martín", "Kevin", "Edwin", "Raúl", "Jhon", "César", "Alonso", "Héctor", "Bryan", "Óscar", "Víctor", "Junior"];
export const APELLIDOS = ["Quispe", "Huamán", "Mamani", "Flores", "Rojas", "Chávez", "Vargas", "Castillo", "Torres", "Ramírez", "Gutiérrez", "Sánchez", "Mendoza", "Paredes", "Ccahuana", "Salazar", "Cárdenas", "Espinoza", "Villanueva", "Ríos"];
export const DISTRITOS = ["Comas", "Los Olivos", "San Martín de Porres", "Independencia", "Carabayllo", "San Juan de Lurigancho", "Ate", "Santa Anita", "La Victoria", "Breña", "Surquillo", "Chorrillos", "Villa El Salvador", "San Juan de Miraflores", "Villa María del Triunfo", "Rímac", "Puente Piedra", "Jesús María", "Lince", "Surco", "Miraflores", "San Miguel"];
export const COLORES = ["#FF5A4E", "#F5A524", "#2BB673", "#3B82F6", "#A855F7", "#EC4899", "#14B8A6", "#F97316", "#6366F1", "#84CC16"];

/** Perfil del rubro para el modo demo (y respaldo honesto sin búsqueda). Conocimiento general, sin fuentes. */
export interface Rubro {
  clave: string; plural: string; cosa: string; rango: string;
  competencia: string[]; resenas: string[]; lenguaje: string[]; horarios: string[];
  perfiles: { perfil: string; valora: string; rechaza: string; edad: [number, number]; f: boolean }[];
  ganchos: string[]; // palabras que suenan al rubro
}

const RUBROS: Rubro[] = [
  {
    clave: "jugos", plural: "juguerías", cosa: "jugo", rango: "entre S/ 5 y S/ 9",
    competencia: ["En los mercados hay varias juguerías juntas y compiten por quién atiende más rápido", "Las juguerías de mercado suelen ofrecer el \"yapa\" del vaso como gancho"],
    resenas: ["En reseñas de juguerías se repite la queja por la demora en hora punta", "Los clientes elogian cuando la fruta se ve fresca y picada al momento"],
    lenguaje: ["Se habla de \"surtido\", \"especial\" y \"con su yapita\"", "\"Bien helado\" y \"sin azúcar\" son pedidos frecuentes"],
    horarios: ["La mayor venta de jugos es de 7 a 10 de la mañana, antes del trabajo y el colegio"],
    perfiles: [
      { perfil: "Mamá que deja a sus hijos en el colegio y pasa por el mercado", valora: "que la atiendan rápido y la fruta sea fresca", rechaza: "esperar más de 5 minutos", edad: [32, 45], f: true },
      { perfil: "Obrero de construcción que desayuna al paso", valora: "un vaso grande que lo llene", rechaza: "los jugos aguados", edad: [24, 40], f: false },
      { perfil: "Estudiante de instituto que cuida su plata", valora: "saber el precio antes de pedir", rechaza: "las sorpresas al pagar", edad: [18, 23], f: false },
      { perfil: "Señora que cuida su salud y pide sin azúcar", valora: "la higiene del puesto", rechaza: "el azúcar de más", edad: [50, 66], f: true },
      { perfil: "Mototaxista que empieza su turno temprano", valora: "que esté abierto desde temprano", rechaza: "los puestos que abren tarde", edad: [26, 44], f: false },
    ],
    ganchos: ["fruta fresca", "bien helado", "recién licuado", "con su yapita"],
  },
  {
    clave: "cafe", plural: "cafeterías", cosa: "café", rango: "entre S/ 6 y S/ 14",
    competencia: ["Las cadenas grandes compiten con promociones por app; las cafeterías de barrio, con trato cercano", "Muchas cafeterías chicas ganan clientes por el postre casero que acompaña al café"],
    resenas: ["En reseñas de cafeterías se valora el wifi y los enchufes para trabajar", "Las quejas más comunes son café tibio y poca atención en hora punta"],
    lenguaje: ["Se dice \"un cafecito\" y \"para llevar\"", "\"Café pasado\" y \"de altura\" generan confianza"],
    horarios: ["Los picos son de 7:30 a 9:30 y de 4 a 6 de la tarde, la hora del lonche"],
    perfiles: [
      { perfil: "Oficinista que compra su café antes de entrar a trabajar", valora: "rapidez y café bien caliente", rechaza: "las colas largas", edad: [25, 38], f: true },
      { perfil: "Freelancer que trabaja desde la cafetería", valora: "un lugar tranquilo con wifi", rechaza: "el ruido y las mesas incómodas", edad: [23, 34], f: false },
      { perfil: "Jubilado que toma su café con un pan", valora: "el trato de siempre", rechaza: "los nombres raros en la carta", edad: [60, 72], f: false },
      { perfil: "Universitaria que estudia para sus parciales", valora: "un buen precio y que la dejen quedarse", rechaza: "que la apuren", edad: [19, 24], f: true },
      { perfil: "Mamá que sale a lonchear con su amiga", valora: "el postre casero", rechaza: "porciones chiquitas", edad: [35, 50], f: true },
    ],
    ganchos: ["cafecito", "recién pasado", "aroma", "de altura"],
  },
  {
    clave: "postres", plural: "pastelerías", cosa: "postre", rango: "entre S/ 4 y S/ 12 la porción",
    competencia: ["Muchas pastelerías de barrio venden por WhatsApp e Instagram con pedidos del día", "Las tortas por porción compiten con las panaderías de la esquina"],
    resenas: ["Las reseñas elogian el sabor casero y que no sea empalagoso", "Se quejan cuando la foto no coincide con lo que llega"],
    lenguaje: ["\"Casero\", \"de la abuela\" y \"bien húmedo\" son palabras que venden", "Se pide \"una tajadita\" o \"para el lonche\""],
    horarios: ["Se vende más en la tarde y los fines de semana; los cumpleaños se piden con un día de anticipación"],
    perfiles: [
      { perfil: "Mamá que compra el lonche para la familia", valora: "que rinda para todos", rechaza: "lo muy caro para el tamaño", edad: [33, 48], f: true },
      { perfil: "Joven que busca un antojo para compartir", valora: "que se vea bonito para la foto", rechaza: "lo que se ve seco", edad: [18, 26], f: true },
      { perfil: "Trabajador que lleva algo a la oficina", valora: "que venga bien empacado", rechaza: "que llegue aplastado", edad: [27, 40], f: false },
      { perfil: "Abuelita que compra para sus nietos", valora: "lo casero y de confianza", rechaza: "los colorantes fuertes", edad: [58, 70], f: true },
      { perfil: "Organizador de cumpleaños de la oficina", valora: "cumplir con la hora de entrega", rechaza: "que no contesten el WhatsApp", edad: [28, 42], f: false },
    ],
    ganchos: ["casero", "bien húmedo", "para el lonche", "antojito"],
  },
  {
    clave: "comida", plural: "restaurantes de menú", cosa: "plato", rango: "entre S/ 10 y S/ 18 el menú",
    competencia: ["En cada cuadra hay un menú; ganan los que publican la carta del día temprano", "Los restaurantes de barrio compiten por porciones generosas y sazón casera"],
    resenas: ["Se elogia la sazón \"como en casa\" y la sopa calientita", "La queja más común es que se acaban los segundos temprano"],
    lenguaje: ["\"Menú del día\", \"entrada y segundo\" y \"su refresco\"", "\"Contundente\" y \"bien servido\" son elogios típicos"],
    horarios: ["El almuerzo se mueve de 12:30 a 2:30; la carta se comparte por WhatsApp desde las 10"],
    perfiles: [
      { perfil: "Trabajador que almuerza cerca de su chamba", valora: "porción generosa y rapidez", rechaza: "esperar mesa", edad: [25, 45], f: false },
      { perfil: "Señora que compra para llevar a casa", valora: "la sazón casera", rechaza: "la comida grasosa", edad: [40, 60], f: true },
      { perfil: "Estudiante con presupuesto ajustado", valora: "que le alcance la plata", rechaza: "los platos chiquitos", edad: [18, 24], f: false },
      { perfil: "Taxista que come al paso", valora: "que esté listo al toque", rechaza: "no tener dónde estacionar", edad: [30, 55], f: false },
      { perfil: "Oficinista que pide por delivery", valora: "que llegue caliente", rechaza: "los táperes que se chorrean", edad: [24, 36], f: true },
    ],
    ganchos: ["sazón casera", "bien servido", "calientito", "al toque"],
  },
  {
    clave: "ropa", plural: "tiendas de ropa y zapatillas", cosa: "look", rango: "entre S/ 60 y S/ 250",
    competencia: ["Las tiendas de Instagram compiten con Gamarra y los centros comerciales con envío rápido", "Muchas tiendas pierden ventas porque no responden rápido los mensajes"],
    resenas: ["Se elogia cuando la talla es exacta y la foto es real", "Las quejas típicas: demora en el envío y fotos que no son del producto"],
    lenguaje: ["\"Original\", \"talla real\" y \"envío a todo Lima\"", "\"Pa' salir\", \"bien facha\" y \"pide la tuya\""],
    horarios: ["En redes se responde más de 7 a 11 de la noche; los envíos se coordinan para el día siguiente"],
    perfiles: [
      { perfil: "Chico que sigue la moda urbana", valora: "que se vea original", rechaza: "las copias mal hechas", edad: [17, 25], f: false },
      { perfil: "Chica que compra por Instagram", valora: "fotos reales y tallas claras", rechaza: "que no le respondan", edad: [19, 30], f: true },
      { perfil: "Papá que busca regalo para su hijo", valora: "que le digan el precio sin rodeos", rechaza: "el \"precio por interno\"", edad: [38, 52], f: false },
      { perfil: "Deportista de fin de semana", valora: "comodidad y durabilidad", rechaza: "lo que se despega rápido", edad: [24, 40], f: false },
      { perfil: "Universitaria que cuida su presupuesto", valora: "pagar con Yape y envío seguro", rechaza: "pagar por adelantado sin garantía", edad: [18, 24], f: true },
    ],
    ganchos: ["original", "talla real", "bien facha", "pide la tuya"],
  },
  {
    clave: "bodega", plural: "bodegas", cosa: "pedido", rango: "precios de mercado",
    competencia: ["Las bodegas compiten con los minimarkets de cadena por cercanía y trato", "Los pedidos por WhatsApp con delivery en la cuadra son cada vez más comunes"],
    resenas: ["Se valora que fíen, que acepten Yape y que tengan de todo", "La queja típica: que no haya sencillo o que cierren temprano"],
    lenguaje: ["\"Caserita\", \"vecino\" y \"al toque\"", "\"¿Tiene Yape?\" es la pregunta más frecuente"],
    horarios: ["Los picos son temprano (pan y leche) y de 6 a 9 de la noche"],
    perfiles: [
      { perfil: "Vecina que compra lo del día", valora: "la confianza y la cercanía", rechaza: "que le cobren de más", edad: [35, 60], f: true },
      { perfil: "Joven que pasa por algo rápido", valora: "pagar con Yape", rechaza: "que no tengan sencillo", edad: [18, 28], f: false },
      { perfil: "Papá que compra el pan de la mañana", valora: "que abran temprano", rechaza: "el pan frío", edad: [30, 50], f: false },
      { perfil: "Señora mayor del barrio", valora: "el trato de siempre", rechaza: "las letras chiquitas", edad: [60, 75], f: true },
      { perfil: "Repartidor que compra al paso", valora: "rapidez", rechaza: "las colas", edad: [22, 35], f: false },
    ],
    ganchos: ["vecino", "al toque", "caserita", "de confianza"],
  },
];

const GENERICO: Rubro = {
  clave: "general", plural: "negocios del rubro", cosa: "pedido", rango: "variados",
  competencia: ["Los negocios de barrio compiten por cercanía, confianza y rapidez", "Quienes publican seguido en redes y WhatsApp se recuerdan más"],
  resenas: ["Las reseñas elogian la atención amable y la buena calidad", "Las quejas típicas: demora y precios que no se ven claros"],
  lenguaje: ["\"Caserito\", \"al toque\" y \"de confianza\"", "Mensajes cortos y directos funcionan mejor en WhatsApp"],
  horarios: ["Las publicaciones se ven más temprano en la mañana y de 7 a 10 de la noche"],
  perfiles: [
    { perfil: "Vecina del barrio que compra seguido", valora: "la confianza", rechaza: "los precios escondidos", edad: [35, 55], f: true },
    { perfil: "Joven que descubre negocios por redes", valora: "una foto que se vea bien", rechaza: "los posts sin información", edad: [18, 26], f: false },
    { perfil: "Trabajador con poco tiempo", valora: "la rapidez", rechaza: "esperar", edad: [26, 42], f: false },
    { perfil: "Mamá que cuida el presupuesto", valora: "que rinda la plata", rechaza: "las sorpresas al pagar", edad: [30, 45], f: true },
    { perfil: "Señor mayor que prefiere lo conocido", valora: "el trato de siempre", rechaza: "las letras chiquitas", edad: [55, 70], f: false },
  ],
  ganchos: ["de confianza", "al toque", "del barrio", "con cariño"],
};

export function rubroDe(n: Negocio): Rubro {
  const t = `${n.rubro} ${n.producto}`.toLowerCase();
  const pat: [string, RegExp][] = [
    ["jugos", /jug|batido|extracto|smoothie|fruta/],
    ["cafe", /caf[eé]|capuch|latte|espresso/],
    ["postres", /postre|torta|keke|pastel|dulce|alfaj|helad|pie|brownie|panader/],
    ["comida", /men[uú]|almuerzo|pollo|cevich|comida|sangu|desayun|chicharr|broaster|salchi|anticuch|restaur|chifa|hamburg|pizza/],
    ["ropa", /ropa|polo|zapat|moda|vestid|casaca|jean|buzo|calzado/],
    ["bodega", /bodega|abarrote|minimarket|tienda/],
  ];
  const k = pat.find(([, re]) => re.test(t))?.[0];
  return RUBROS.find((r) => r.clave === k) ?? GENERICO;
}
