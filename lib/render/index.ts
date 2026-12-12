// CONTRATO del render (lo implementa el agente de Render; el Motor solo llama a estas funciones).
// Todo es determinista: mismas entradas → misma imagen. Precio y nombre se leen de pelea.negocio.
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import JSZip from "jszip";
import type { Campana, Formato, Pelea } from "../types";
import { bufferFuente, fuentesSatori } from "./fuentes";
import { MEDIDAS, PLANTILLAS, PLANTILLA_POR_ESTILO, contraste, medir, nombreFormato, plan, recorteFoto } from "./plantillas";

export { MEDIDAS, PLANTILLAS, PLANTILLA_POR_ESTILO };
export interface PlantillaInfo { id: string; nombre: string; descripcion: string }

const FORMATOS: Formato[] = ["post", "historia", "banner", "volante"];

/**
 * PNG de una pieza. `intento` 1 = la apuesta del Diseñador (tipografía grande, sin autoajuste);
 * intento ≥ 2 = aplica correcciones (autoajuste de texto, más contraste, encuadre del producto).
 */
export async function renderPieza(
  pelea: Pelea, campana: Campana, formato: Formato, plantilla: string, intento: number,
): Promise<Buffer> {
  const pl = plan(pelea, campana, formato, plantilla, intento);
  const corr = intento >= 2;
  const t = medir(pl.titular, campana.titular, corr);
  const c = pl.copy && pl.copyTexto ? medir(pl.copy, pl.copyTexto, corr, true) : undefined;
  const { w, h } = MEDIDAS[formato];
  const svg = await satori(pl.dibujar(t, c), { width: w, height: h, fonts: fuentesSatori() });
  return Buffer.from(new Resvg(svg, { fitTo: { mode: "original" } }).render().asPng());
}

// Tamaños mínimos legibles (px) en cada formato, para el texto y para el titular.
const MIN_TEXTO: Record<Formato, number> = { post: 26, historia: 30, banner: 22, volante: 38 };

/** Problemas medibles en código (texto que se sale, contraste bajo, letra muy chica). Vacío = ok. */
export async function chequeoPieza(
  pelea: Pelea, campana: Campana, formato: Formato, plantilla: string, intento: number,
): Promise<string[]> {
  const pl = plan(pelea, campana, formato, plantilla, intento);
  const corr = intento >= 2;
  const en = nombreFormato(formato);
  const out: string[] = [];
  const lin = (n: number) => `${n} línea${n === 1 ? "" : "s"}`;

  const t = medir(pl.titular, campana.titular, corr);
  if (t.sobra) out.push(`El titular no entra en ${en}: se sale ${lin(t.sobra)} del área segura`);
  if (t.palabraAncha) out.push(`El titular no entra a lo ancho en ${en}: "${t.palabraAncha}" se sale ${Math.ceil(t.anchoMax - pl.titular.w)} px`);
  if (t.size < MIN_TEXTO[formato] * 2) out.push(`El titular queda en ${Math.round(t.size)} px, muy chico para ${en}`);

  if (pl.copy && pl.copyTexto) {
    const c = medir(pl.copy, pl.copyTexto, corr, true);
    if (c.sobra) out.push(`El texto no entra en ${en}: le falta${c.sobra === 1 ? "" : "n"} ${lin(c.sobra)} de espacio`);
    if (c.size < MIN_TEXTO[formato]) out.push(`La letra del texto queda en ${Math.round(c.size)} px, muy chica para ${en}`);
  }
  for (const p of pl.contrastes) {
    const r = contraste(p.texto, p.fondo);
    if (r < p.min) out.push(`${p.que} tiene poco contraste con el fondo (${r.toFixed(1)}:1, debería ser al menos ${p.min}:1)`);
  }
  if (!pelea.fotoRecortada && !corr) {
    const r = recorteFoto(pelea.foto, pl.fotoCaja);
    if (r > 0.25) out.push(`La foto del producto se corta en ${en}: queda fuera el ${Math.round(r * 100)}% de la imagen`);
  }
  return out;
}

/** Plantilla e intento que valen para un formato: el último aprobado, si no el último registrado. */
export function piezaFinal(pelea: Pelea, formato: Formato): { plantilla: string; intento: number } {
  const ps = pelea.piezas.filter((p) => p.formato === formato).sort((a, b) => a.intento - b.intento);
  const p = ps.filter((x) => x.estado === "aprobada").pop() ?? ps.pop();
  const ganadora = pelea.campanas.find((c) => c.id === pelea.ganadora);
  return p ? { plantilla: p.plantilla, intento: p.intento } : { plantilla: PLANTILLA_POR_ESTILO[ganadora?.estilo ?? "humor"], intento: 1 };
}

function ganadora(pelea: Pelea): Campana {
  const c = pelea.campanas.find((x) => x.id === pelea.ganadora);
  if (!c) throw new Error("La pelea todavía no tiene campaña ganadora");
  return c;
}

async function pngFinal(pelea: Pelea, formato: Formato): Promise<Buffer> {
  const { plantilla, intento } = piezaFinal(pelea, formato);
  return renderPieza(pelea, ganadora(pelea), formato, plantilla, intento);
}

/** Volante A5 en PDF (usa el PNG de formato "volante"). */
export async function volantePdf(pelea: Pelea): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Volante — ${pelea.negocio.nombre}`);
  const img = await doc.embedPng(await pngFinal(pelea, "volante"));
  const page = doc.addPage([419.53, 595.28]);
  page.drawImage(img, { x: 0, y: 0, width: 419.53, height: 595.28 });
  return doc.save();
}

// ---------- reporte ----------
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = { coral: hex("#FF4D4D"), fondo: hex("#FFF6EE"), tinta: hex("#21181B"), gris: hex("#6B5E60"), tarjeta: hex("#FFFFFF"), linea: hex("#F1DED2"), verde: hex("#1F9D55") };

function envolver(t: string, f: PDFFont, size: number, maxW: number): string[] {
  const out: string[] = [];
  let a = "";
  for (const p of t.replace(/\s+/g, " ").trim().split(" ")) {
    const prueba = a ? `${a} ${p}` : p;
    if (!a || f.widthOfTextAtSize(prueba, size) <= maxW) a = prueba;
    else { out.push(a); a = p; }
  }
  if (a) out.push(a);
  return out;
}

/** Reporte de 1 página en PDF a partir de pelea.reporte, votos y jurados. */
export async function reportePdf(pelea: Pelea): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const F = {
    titulo: await doc.embedFont(bufferFuente("grotesk"), { subset: true }),
    medio: await doc.embedFont(bufferFuente("groteskMedio"), { subset: true }),
    texto: await doc.embedFont(bufferFuente("inter"), { subset: true }),
    semi: await doc.embedFont(bufferFuente("interSemi"), { subset: true }),
  };
  const W = 595.28, H = 841.89, M = 44, AW = W - 2 * M, PISO = 54;
  const page: PDFPage = doc.addPage([W, H]);
  doc.setTitle(`Reporte Pulso — ${pelea.negocio.nombre}`);
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.fondo });

  const g = ganadora(pelea);
  const alt = pelea.campanas.find((c) => c.id === pelea.alternativa)
    ?? [...pelea.campanas].filter((c) => c.id !== g.id).sort((a, b) => b.elo - a.elo)[0];
  const rep = pelea.reporte;
  const votosG = pelea.votos.filter((v) => v.ganadora === g.id);
  const duelosG = pelea.votos.filter((v) => v.a === g.id || v.b === g.id);

  // Cabecera con la línea de pulso
  page.drawRectangle({ x: 0, y: H - 92, width: W, height: 92, color: C.coral });
  page.drawSvgPath("M0 0 L90 0 L106 -22 L124 26 L140 -8 L152 0 L230 0", { x: W - M - 230, y: H - 44, borderColor: hex("#FFFFFF"), borderWidth: 2.2, borderOpacity: 0.55 });
  page.drawText("Pulso", { x: M, y: H - 50, size: 22, font: F.titulo, color: hex("#FFFFFF") });
  page.drawText("Reporte de la campaña ganadora", { x: M + 74, y: H - 48, size: 12, font: F.medio, color: hex("#FFFFFF") });
  const fecha = new Date(pelea.creada).toLocaleDateString("es-PE", { day: "numeric", month: "long", year: "numeric" });
  const sub = `${pelea.negocio.nombre} · ${pelea.negocio.producto} · ${pelea.negocio.distrito} · ${fecha}`;
  page.drawText(envolver(sub, F.texto, 10, AW)[0], { x: M, y: H - 80, size: 10, font: F.texto, color: hex("#FFFFFF") });

  let y = H - 120;
  let pintar = true; // en falso solo mide (para dibujar el fondo de la tarjeta antes que su texto)
  const hay = (alto: number) => y - alto > PISO;
  const parrafo = (t: string, o: { f?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; x?: number; w?: number; max?: number; lh?: number } = {}) => {
    const f = o.f ?? F.texto, size = o.size ?? 9.5, lh = (o.lh ?? 1.38) * size, x = o.x ?? M, w = o.w ?? AW;
    let ls = envolver(t, f, size, w);
    const max = Math.min(o.max ?? 99, Math.floor((y - PISO) / lh));
    if (max <= 0) return;
    if (ls.length > max) { ls = ls.slice(0, max); ls[max - 1] = ls[max - 1].replace(/[\s,;:.]*\S*$/, "") + "…"; }
    for (const l of ls) { y -= lh; if (pintar) page.drawText(l, { x, y, size, font: f, color: o.color ?? C.tinta }); }
  };
  const seccion = (t: string) => { if (!hay(40)) return false; y -= 14; parrafo(t, { f: F.titulo, size: 12.5, color: C.coral }); y -= 3; return true; };

  // Tarjeta de la ganadora
  const tarjetaTop = y;
  const ga = duelosG.length ? `Ganó ${votosG.length} de ${duelosG.length} duelos` : "";
  const cuerpoTarjeta = () => {
    y = tarjetaTop - 8;
    parrafo("Campaña ganadora", { f: F.semi, size: 9, color: C.gris, x: M + 16, w: AW - 150 });
    parrafo(`“${g.titular}”`, { f: F.titulo, size: 19, x: M + 16, w: AW - 150, max: 2, lh: 1.15 });
    parrafo(g.copy, { size: 9.5, x: M + 16, w: AW - 150, max: 3 });
    parrafo(`${g.cta} · ${pelea.negocio.precio}${ga ? ` · ${ga}` : ""}`, { f: F.semi, size: 9.5, x: M + 16, w: AW - 150, max: 1 });
    y -= 12;
  };
  pintar = false; cuerpoTarjeta(); pintar = true;
  const altoTarjeta = Math.max(tarjetaTop - y, 78);
  page.drawRectangle({ x: M, y: tarjetaTop - altoTarjeta, width: AW, height: altoTarjeta, color: C.tarjeta, borderColor: C.linea, borderWidth: 1 });
  page.drawRectangle({ x: M, y: tarjetaTop - altoTarjeta, width: 4, height: altoTarjeta, color: C.coral });
  cuerpoTarjeta();
  y = tarjetaTop - altoTarjeta;
  const pts = String(Math.round(g.elo));
  page.drawText("puntaje", { x: W - M - 16 - F.semi.widthOfTextAtSize("puntaje", 9), y: tarjetaTop - 22, size: 9, font: F.semi, color: C.gris });
  page.drawText(pts, { x: W - M - 16 - F.titulo.widthOfTextAtSize(pts, 34), y: tarjetaTop - 58, size: 34, font: F.titulo, color: C.coral });

  if (alt) {
    y -= 10;
    parrafo(`Segunda opción: “${alt.titular}” (puntaje ${Math.round(alt.elo)}). Sirve si quieres variar la próxima semana.`, { f: F.semi, size: 9.5, color: C.gris, max: 2 });
  }

  if (seccion("Por qué ganó")) {
    const texto = rep?.porQueGano ?? (duelosG.length
      ? `Ganó ${votosG.length} de ${duelosG.length} duelos frente al jurado de compradores y terminó con el puntaje más alto.`
      : "Terminó con el puntaje más alto del torneo.");
    parrafo(texto, { max: 4 });
  }

  // Qué dijo cada jurado: su voto más reciente que involucra a la ganadora.
  const dichos = pelea.jurados.map((j) => {
    const v = [...pelea.votos].reverse().find((x) => x.jurado === j.id && (x.a === g.id || x.b === g.id));
    return v ? { j, v } : null;
  }).filter((x): x is NonNullable<typeof x> => !!x);
  if (dichos.length && seccion("Qué dijo el jurado")) {
    for (const { j, v } of dichos.slice(0, 8)) {
      if (!hay(26)) break;
      const yIni = y;
      parrafo(`${j.nombre}, ${j.edad}`, { f: F.semi, size: 9, w: 120, max: 1, lh: 1.3 });
      const yNom = y; y = yIni;
      const marca = v.ganadora === g.id ? "Votó por la ganadora: " : "Prefirió otra: ";
      parrafo(`${marca}“${v.razon}”`, { size: 9, x: M + 128, w: AW - 128, max: 2, lh: 1.3, color: v.ganadora === g.id ? C.tinta : C.gris });
      y = Math.min(y, yNom) - 3;
    }
  }

  const perdedoras = rep?.porQuePerdieron?.length
    ? rep.porQuePerdieron.map((p) => ({ c: pelea.campanas.find((c) => c.id === p.campana), motivo: p.motivo }))
    : pelea.campanas.filter((c) => c.id !== g.id).sort((a, b) => b.elo - a.elo).map((c) => {
        const d = pelea.votos.filter((v) => v.a === c.id || v.b === c.id);
        const per = d.filter((v) => v.ganadora !== c.id).length;
        return { c, motivo: d.length ? `Perdió ${per} de ${d.length} duelos.` : "Quedó con menos puntaje." };
      });
  if (perdedoras.length && seccion("Por qué perdieron las otras")) {
    for (const p of perdedoras.slice(0, 5)) {
      if (!hay(16)) break;
      parrafo(`${p.c ? `“${p.c.titular}”` : "Otra campaña"}: ${p.motivo}`, { size: 9, max: 2, lh: 1.3 });
      y -= 2;
    }
  }

  if (seccion("Cuándo publicar")) {
    const cuando = rep?.cuandoPublicar ?? (pelea.investigacion?.horarios?.[0]
      ? `Según lo que encontramos: ${pelea.investigacion.horarios[0]}`
      : "Publica en la mañana, una hora antes de tu hora más fuerte, y repite la historia al mediodía.");
    parrafo(cuando, { max: 3 });
  }

  if (pelea.plan === "agencia" && pelea.enjambre?.length && seccion("Lo que dijo el enjambre por grupo de clientes")) {
    for (const s of pelea.segmentos ?? []) {
      if (!hay(14)) break;
      const celdas = pelea.enjambre.filter((e) => e.segmento === s.id);
      const total = celdas.reduce((a, e) => a + e.votos, 0);
      const top = [...celdas].sort((a, b) => b.votos - a.votos)[0];
      if (!top || !total) continue;
      const camp = pelea.campanas.find((c) => c.id === top.campana);
      parrafo(`${s.nombre}: prefiere “${camp?.titular ?? top.campana}” (${Math.round((100 * top.votos) / total)}% de ${total} votos).`, { size: 9, max: 2, lh: 1.3 });
    }
  }
  if (rep?.riesgos?.length && seccion("Riesgos")) {
    for (const r of rep.riesgos.slice(0, 4)) { if (!hay(14)) break; parrafo(`• ${r}`, { size: 9, max: 2, lh: 1.3 }); }
  }

  page.drawLine({ start: { x: M, y: 40 }, end: { x: W - M, y: 40 }, thickness: 0.6, color: C.linea });
  page.drawText("Hecho con Pulso. El jurado son compradores simulados a partir de datos reales del barrio.", { x: M, y: 26, size: 8, font: F.texto, color: C.gris });
  return doc.save();
}

// ---------- textos ----------
/** URL pública: la del entorno, o la que Render asigna al servicio, o local. */
const APP = () =>
  (process.env.NEXT_PUBLIC_APP_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/$/, "");
/** Hashtag sin tildes (deja la ñ) ni espacios: "San Juan de Lurigancho" → "SanJuanDeLurigancho". */
const tag = (s: string) => s.normalize("NFD").replace(/[̀-̂̄-ͯ]/g, "").normalize("NFC")
  .split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w[0].toLocaleUpperCase("es-PE") + w.slice(1)).join("");

/** textos.txt: copy del post, mensaje para WhatsApp y hashtags. */
export function textosTxt(pelea: Pelea): string {
  const g = ganadora(pelea);
  const n = pelea.negocio;
  const tags = [...new Set([tag(n.distrito), tag(n.rubro + " " + n.distrito), tag(n.producto), tag(n.nombre), tag(n.rubro), tag("Hecho en Perú")])]
    .filter(Boolean).map((t) => `#${t}`);
  return [
    "TEXTO PARA EL POST",
    "",
    g.titular,
    "",
    g.copy,
    "",
    `${g.cta} · ${n.precio}`,
    `${n.nombre} · ${n.distrito}`,
    "",
    "",
    "MENSAJE PARA DIFUNDIR POR WHATSAPP",
    "",
    `*${g.titular}*`,
    g.copy,
    `Precio: *${n.precio}*`,
    `${g.cta} en ${n.nombre} (${n.distrito}).`,
    `Mira la campaña: ${APP()}/resultado/${pelea.id}`,
    "",
    "",
    "HASHTAGS",
    "",
    tags.join(" "),
    "",
  ].join("\n");
}

/** .zip con post.png, historia.png, banner.png, volante.pdf, textos.txt, reporte.pdf */
export async function paqueteZip(pelea: Pelea): Promise<Uint8Array> {
  const [post, historia, banner, volante, reporte] = await Promise.all([
    pngFinal(pelea, "post"), pngFinal(pelea, "historia"), pngFinal(pelea, "banner"), volantePdf(pelea), reportePdf(pelea),
  ]);
  const zip = new JSZip();
  zip.file("post.png", post).file("historia.png", historia).file("banner.png", banner)
    .file("volante.pdf", volante).file("textos.txt", textosTxt(pelea)).file("reporte.pdf", reporte);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

/** Nombre de archivo seguro: "Jugos Doña Rosa" → "jugos-dona-rosa". */
export const slugArchivo = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "campana";

export { FORMATOS };
