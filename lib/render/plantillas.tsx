// Las 4 plantillas fijas de Pulso. Todo va en posición absoluta sobre cajas medidas,
// así el chequeo mide exactamente lo mismo que se dibuja.
import type { ReactElement } from "react";
import type { Campana, Estilo, Formato, Pelea } from "../types";
import { ancho, css, partir, type FuenteId } from "./fuentes";

export const MEDIDAS: Record<Formato, { w: number; h: number }> = {
  post: { w: 1080, h: 1080 },
  historia: { w: 1080, h: 1920 },
  banner: { w: 1200, h: 628 },
  volante: { w: 1748, h: 2480 }, // A5 a 300 dpi; el PDF incrusta esta imagen
};

export const PLANTILLAS = [
  { id: "pulso", nombre: "Pulso coral", descripcion: "Bloque de color fuerte, titular enorme y el producto grande. Moderna y alegre." },
  { id: "chicha", nombre: "Cartel de barrio", descripcion: "Letras gruesas fosforescentes sobre negro, como los afiches chicha del mercado." },
  { id: "vitrina", nombre: "Vitrina", descripcion: "La foto del producto manda; franja clara abajo con titular y precio." },
  { id: "sello", nombre: "Oferta", descripcion: "Fondo amarillo y el precio gigante dentro de un sello rojo. Para promociones." },
];

/** Plantilla sugerida según el estilo de la campaña (el Diseñador puede elegir otra). */
export const PLANTILLA_POR_ESTILO: Record<Estilo, string> = { oferta: "sello", barrio: "chicha", humor: "pulso" };

// ---------- color ----------
export const INK = "#21181B";
const CREMA = "#FFF4E8";
const CORAL = "#FF4D4D";
const BLANCO = "#FFFFFF";

function lum(hex: string): number {
  const h = hex.replace("#", "");
  const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Contraste WCAG entre dos colores hex. */
export function contraste(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
const hexOk = (c?: string) => !!c && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c);
/** En correcciones, si el texto no llega al mínimo cambia a blanco o tinta (el que más contraste dé). */
function legible(texto: string, fondo: string, min: number, corr: boolean): string {
  if (!corr || contraste(texto, fondo) >= min) return texto;
  const mejor = contraste(BLANCO, fondo) >= contraste(INK, fondo) ? BLANCO : INK;
  // Con fondos de tono medio ni blanco ni tinta llegan: negro puro siempre da al menos 4.5:1 frente a blanco.
  if (contraste(mejor, fondo) >= min) return mejor;
  return contraste(BLANCO, fondo) >= contraste("#000000", fondo) ? BLANCO : "#000000";
}

// ---------- datos ----------
export interface Datos {
  titular: string; copy: string; copyCorto: string; cta: string; precio: string;
  negocio: string; distrito: string; foto: string; recortada: boolean; logo?: string; colores: string[];
}

export function datos(p: Pelea, c: Campana): Datos {
  const copy = c.copy.trim();
  // Primera oración (máx 18 palabras) para el post; el copy completo va en volante y textos.txt.
  const primera = (copy.match(/^.+?[.!?](\s|$)/)?.[0] ?? copy).trim();
  const pal = primera.split(/\s+/);
  return {
    titular: c.titular.trim(), copy, copyCorto: pal.length > 18 ? pal.slice(0, 18).join(" ") + "…" : primera,
    cta: c.cta.trim(), precio: p.negocio.precio.trim(), negocio: p.negocio.nombre.trim(), distrito: p.negocio.distrito.trim(),
    foto: p.foto, recortada: p.fotoRecortada, logo: p.marca?.logo, colores: (p.marca?.colores ?? []).filter(hexOk),
  };
}

// ---------- medición ----------
export interface Caja { x: number; y: number; w: number; h: number }
export interface TextoSpec extends Caja {
  fuente: FuenteId; size: number; min: number; lh: number; tracking?: number; upper?: boolean;
  abajo?: boolean; // las líneas se apoyan en el borde inferior de la caja (si sobran, suben)
}
export interface Medida { lineas: string[]; size: number; alto: number; sobra: number; anchoMax: number; palabraAncha?: string }

export function medir(spec: TextoSpec, texto: string, ajustar: boolean, cortar = false): Medida {
  const t = spec.upper ? texto.toLocaleUpperCase("es-PE") : texto;
  const calc = (size: number): Medida => {
    const tr = (spec.tracking ?? 0) * size;
    const lineas = partir(t, spec.fuente, size, spec.w, tr);
    const alto = lineas.length * size * spec.lh;
    const anchos = lineas.map((l) => ancho(l, spec.fuente, size, tr));
    const caben = Math.max(1, Math.floor(spec.h / (size * spec.lh) + 0.001));
    const ancha = lineas.find((_, i) => anchos[i] > spec.w + 1);
    return { lineas, size, alto, sobra: Math.max(0, lineas.length - caben), anchoMax: Math.max(...anchos), palabraAncha: ancha };
  };
  let m = calc(spec.size);
  if (ajustar) {
    for (let s = spec.size; s >= spec.min; s -= Math.max(1, Math.round(spec.size * 0.02))) {
      m = calc(s);
      if (!m.sobra && !m.palabraAncha) break;
    }
    if (cortar && m.sobra) {
      const caben = m.lineas.length - m.sobra;
      const lineas = m.lineas.slice(0, caben);
      lineas[caben - 1] = lineas[caben - 1].replace(/[\s,;:.]*\S*$/, "") + "…";
      m = { ...m, lineas, sobra: 0, alto: caben * m.size * spec.lh };
    }
  }
  return m;
}

/** Tamaño para que un texto de una sola línea entre en maxW (precio, CTA, nombre). Nunca se corta. */
function encajar(texto: string, fuente: FuenteId, size: number, maxW: number): number {
  const w = ancho(texto, fuente, size);
  return w <= maxW ? size : Math.floor((size * maxW) / w);
}

// ---------- foto ----------
/** Ancho y alto de una imagen PNG o JPEG en data URL (para saber cuánto se recorta). */
export function medidasFoto(dataUrl: string): { w: number; h: number } | null {
  const i = dataUrl.indexOf(",");
  if (i < 0) return null;
  const b = Buffer.from(dataUrl.slice(i + 1, i + 1 + 200000), "base64");
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let o = 2;
    while (o + 9 < b.length) {
      if (b[o] !== 0xff) { o++; continue; }
      const m = b[o + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b.readUInt16BE(o + 5), w: b.readUInt16BE(o + 7) };
      o += 2 + b.readUInt16BE(o + 2);
    }
  }
  return null;
}

/** Porción de la foto que queda fuera si se llena la caja (object-fit: cover). */
export function recorteFoto(foto: string, caja: { w: number; h: number }): number {
  const m = medidasFoto(foto);
  if (!m || !m.w || !m.h) return 0;
  const rf = m.w / m.h, rc = caja.w / caja.h;
  return 1 - Math.min(rf, rc) / Math.max(rf, rc);
}

// ---------- piezas comunes ----------
const abs = (c: Caja) => ({ position: "absolute" as const, left: c.x, top: c.y, width: c.w, height: c.h, display: "flex" as const });

function Lineas({ spec, m, colores, align = "left" }: { spec: TextoSpec; m: Medida; colores: string[]; align?: "left" | "center" }) {
  return (
    <div style={{ position: "absolute", left: spec.x, top: spec.abajo ? spec.y + spec.h - m.alto : spec.y, width: spec.w, display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : "flex-start" }}>
      {m.lineas.map((l, i) => (
        <div key={i} style={{
          display: "flex", whiteSpace: "pre", height: m.size * spec.lh, lineHeight: spec.lh, fontSize: m.size,
          letterSpacing: (spec.tracking ?? 0) * m.size, color: colores[i % colores.length], ...css(spec.fuente),
        }}>{l}</div>
      ))}
    </div>
  );
}

/** Producto: si vino recortado flota con sombra; si no, va en una tarjeta con marco. */
function Foto({ c, d, corr, marco = BLANCO, giro = 0, radio = 28, sombra = true }: {
  c: Caja; d: Datos; corr: boolean; marco?: string; giro?: number; radio?: number; sombra?: boolean;
}) {
  if (d.recortada) {
    return (
      <div style={{ ...abs(c), alignItems: "center", justifyContent: "center" }}>
        <img src={d.foto} width={c.w} height={c.h} style={{ width: c.w, height: c.h, objectFit: "contain", filter: sombra ? `drop-shadow(0px ${Math.round(c.h * 0.03)}px ${Math.round(c.h * 0.04)}px rgba(0,0,0,0.35))` : undefined }} />
      </div>
    );
  }
  const b = Math.round(Math.min(c.w, c.h) * 0.035);
  const mf = corr ? medidasFoto(d.foto) : null;
  if (mf && mf.w && mf.h) {
    // Corrección: la tarjeta toma la forma de la foto para mostrar el producto completo sin franjas.
    const esc = Math.min((c.w - 2 * b) / mf.w, (c.h - 2 * b) / mf.h);
    const w = Math.round(mf.w * esc) + 2 * b, h = Math.round(mf.h * esc) + 2 * b;
    c = { x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h };
  }
  return (
    <div style={{ ...abs(c), backgroundColor: marco, borderRadius: radio, transform: giro && !corr ? `rotate(${giro}deg)` : undefined, boxShadow: sombra ? "0px 18px 40px rgba(0,0,0,0.28)" : undefined }}>
      <img src={d.foto} width={c.w - 2 * b} height={c.h - 2 * b} style={{ position: "absolute", left: b, top: b, width: c.w - 2 * b, height: c.h - 2 * b, objectFit: corr ? "contain" : "cover", borderRadius: Math.max(0, radio - b) }} />
    </div>
  );
}

function Logo({ d, x, y, h }: { d: Datos; x: number; y: number; h: number }) {
  if (!d.logo) return null;
  return (
    <div style={{ position: "absolute", left: x, top: y, height: h, width: h * 2.4, display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: BLANCO, borderRadius: h * 0.22 }}>
      <img src={d.logo} height={h * 0.76} width={h * 2.16} style={{ objectFit: "contain", width: h * 2.16, height: h * 0.76 }} />
    </div>
  );
}

function Texto({ c, t, fuente, size, color, align = "left", tracking = 0 }: {
  c: Caja; t: string; fuente: FuenteId; size: number; color: string; align?: "left" | "center" | "right"; tracking?: number;
}) {
  const s = encajar(t, fuente, size, c.w - Math.abs(tracking) * t.length);
  return (
    <div style={{ ...abs(c), alignItems: "center", justifyContent: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start", whiteSpace: "pre", fontSize: s, lineHeight: 1, color, letterSpacing: tracking, ...css(fuente) }}>{t}</div>
  );
}

function Pastilla({ c, t, fondo, color, fuente = "interBold" as FuenteId }: { c: Caja; t: string; fondo: string; color: string; fuente?: FuenteId }) {
  const size = encajar(t, fuente, c.h * 0.42, c.w - c.h * 0.8);
  return (
    <div style={{ ...abs(c), alignItems: "center", justifyContent: "center", backgroundColor: fondo, borderRadius: c.h / 2, color, fontSize: size, whiteSpace: "pre", ...css(fuente) }}>{t}</div>
  );
}

function estrella(r: number, puntas: number, hondo: number): string {
  const pts: string[] = [];
  for (let i = 0; i < puntas * 2; i++) {
    const rr = i % 2 ? r * hondo : r;
    const a = (Math.PI * i) / puntas - Math.PI / 2;
    pts.push(`${(r + rr * Math.cos(a)).toFixed(1)},${(r + rr * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

// ---------- plantillas ----------
export interface Par { que: string; texto: string; fondo: string; min: number }
export interface Plan {
  titular: TextoSpec;
  copy?: TextoSpec;
  copyTexto?: string;
  contrastes: Par[];
  fotoCaja: Caja;
  dibujar(t: Medida, c?: Medida): ReactElement;
}
interface Ctx { f: Formato; W: number; H: number; k: number; m: Caja; d: Datos; corr: boolean }

/** Área segura por formato (márgenes de impresión en el volante, interfaz de Instagram en la historia). */
function marco(f: Formato): Caja {
  const { w, h } = MEDIDAS[f];
  const [l, t, r, b] = { post: [64, 64, 64, 64], historia: [72, 220, 72, 250], banner: [56, 44, 56, 44], volante: [150, 150, 150, 150] }[f];
  return { x: l, y: t, w: w - l - r, h: h - t - b };
}

const ES: Record<Formato, string> = { post: "el post", historia: "la historia", banner: "el banner", volante: "el volante" };
export const nombreFormato = (f: Formato) => ES[f];

// 1) PULSO CORAL ---------------------------------------------------------------
function pulso(x: Ctx): Plan {
  const { f, W, H, k, m, d, corr } = x;
  const fondo = d.colores[0] ?? CORAL;
  const tinta = legible(INK, fondo, 4.5, corr);
  const placa = d.colores[1] ?? CREMA;
  const placaTinta = legible(INK, placa, 3, corr);
  const precioTinta = legible(placa, INK, 3, corr);
  const contrastes: Par[] = [
    { que: "El titular", texto: tinta, fondo, min: 3 },
    { que: "El nombre del negocio", texto: tinta, fondo, min: 4.5 },
    { que: "El precio", texto: precioTinta, fondo: INK, min: 3 },
    { que: "El botón", texto: placaTinta, fondo: placa, min: 3 }, // letra grande y gruesa: 3:1 (WCAG)
  ];
  const cab = 56 * k;
  if (f === "banner") {
    const titular: TextoSpec = { x: m.x, y: m.y + 70, w: 640, h: 300, fuente: "grotesk", size: 104, min: 50, lh: 0.95, tracking: -0.03 };
    const fotoCaja = { x: 760, y: 40, w: 400, h: 548 };
    return {
      titular, contrastes, fotoCaja,
      dibujar: (t) => (
        <div style={{ width: W, height: H, display: "flex", backgroundColor: fondo, position: "relative" }}>
          <div style={{ position: "absolute", right: -120, top: -60, width: 620, height: 760, borderRadius: 400, backgroundColor: placa, opacity: 0.22, display: "flex" }} />
          <Logo d={d} x={m.x} y={m.y} h={44} />
          <Texto c={{ x: m.x + (d.logo ? 120 : 0), y: m.y, w: 520, h: 44 }} t={d.negocio} fuente="interBold" size={30} color={tinta} />
          <Lineas spec={titular} m={t} colores={[tinta]} />
          <div style={{ position: "absolute", left: m.x, top: 448, width: 230, height: 120, borderRadius: 26, backgroundColor: INK, display: "flex" }} />
          <Texto c={{ x: m.x + 16, y: 448, w: 198, h: 120 }} t={d.precio} fuente="grotesk" size={78} color={precioTinta} align="center" />
          <Pastilla c={{ x: m.x + 254, y: 478, w: 380, h: 64 }} t={d.cta} fondo={placa} color={placaTinta} />
          <Foto c={fotoCaja} d={d} corr={corr} giro={3} />
        </div>
      ),
    };
  }
  const hTit = { post: 0.33, historia: 0.34, volante: 0.31 }[f] * m.h;
  const titular: TextoSpec = { x: m.x, y: m.y + cab + 28 * k, w: m.w, h: hTit, fuente: "grotesk", size: { post: 112, historia: 156, volante: 236 }[f], min: { post: 64, historia: 84, volante: 110 }[f], lh: 0.95, tracking: -0.03, abajo: true };
  const yB = titular.y + titular.h + 36 * k;
  const pie = 96 * k; // botón abajo
  const colIzq = f === "historia" ? 0 : m.w * 0.4;
  const fotoCaja = f === "historia"
    ? { x: m.x + 40, y: yB, w: m.w - 80, h: m.y + m.h - pie - 60 - yB }
    : { x: m.x + colIzq + 30 * k, y: yB, w: m.w - colIzq - 30 * k, h: m.y + m.h - yB };
  const disco = Math.min(fotoCaja.w, fotoCaja.h) * 1.08;
  const precioC: Caja = f === "historia"
    ? { x: m.x, y: fotoCaja.y + fotoCaja.h - 340, w: 340, h: 340 }
    : { x: m.x, y: m.y + m.h - pie - 24 * k - 170 * k, w: colIzq, h: 170 * k };
  const copy: TextoSpec | undefined = f === "historia" ? undefined : {
    x: m.x, y: yB, w: colIzq, h: precioC.y - 28 * k - yB, fuente: "interSemi", size: f === "post" ? 30 : 46, min: f === "post" ? 26 : 38, lh: 1.3,
  };
  if (copy) contrastes.push({ que: "El texto", texto: tinta, fondo, min: 4.5 });
  const cta: Caja = f === "historia" ? { x: m.x, y: m.y + m.h - pie, w: m.w, h: pie } : { x: m.x, y: m.y + m.h - pie, w: colIzq, h: pie };
  return {
    titular, copy, copyTexto: f === "post" ? d.copyCorto : d.copy, contrastes, fotoCaja,
    dibujar: (t, c) => (
      <div style={{ width: W, height: H, display: "flex", backgroundColor: fondo, position: "relative" }}>
        <div style={{ position: "absolute", left: fotoCaja.x + fotoCaja.w / 2 - disco / 2, top: fotoCaja.y + fotoCaja.h / 2 - disco / 2, width: disco, height: disco, borderRadius: disco, backgroundColor: placa, opacity: 0.3, display: "flex" }} />
        <Logo d={d} x={m.x} y={m.y} h={cab} />
        <Texto c={{ x: m.x + (d.logo ? cab * 2.6 : 0), y: m.y, w: m.w * 0.6, h: cab }} t={d.negocio} fuente="interBold" size={34 * k} color={tinta} />
        <Texto c={{ x: m.x + m.w * 0.6, y: m.y, w: m.w * 0.4, h: cab }} t={d.distrito} fuente="interSemi" size={30 * k} color={tinta} align="right" />
        <div style={{ position: "absolute", left: m.x, top: m.y + cab + 10 * k, width: m.w, height: 4 * k, backgroundColor: tinta, opacity: 0.85, display: "flex" }} />
        <Foto c={fotoCaja} d={d} corr={corr} giro={3} />
        <Lineas spec={titular} m={t} colores={[tinta]} />
        {copy && c && <Lineas spec={copy} m={c} colores={[tinta]} />}
        {f === "historia"
          ? <div style={{ ...abs(precioC), borderRadius: 170, backgroundColor: INK, alignItems: "center", justifyContent: "center", transform: corr ? undefined : "rotate(-8deg)" }}>
              <Texto c={{ x: 34, y: 0, w: 272, h: 340 }} t={d.precio} fuente="grotesk" size={128} color={precioTinta} align="center" />
            </div>
          : <div style={{ ...abs(precioC), borderRadius: 26 * k, backgroundColor: INK }}>
              <Texto c={{ x: 24 * k, y: 0, w: precioC.w - 48 * k, h: precioC.h }} t={d.precio} fuente="grotesk" size={118 * k} color={precioTinta} align="center" />
            </div>}
        <Pastilla c={cta} t={d.cta} fondo={placa} color={placaTinta} />
      </div>
    ),
  };
}

// 2) CARTEL CHICHA -------------------------------------------------------------
const FLUO = ["#FFE600", "#FF2E93", "#3BFF7B"];
function chicha(x: Ctx): Plan {
  const { f, W, H, k, m, d, corr } = x;
  const negro = "#000000";
  const fluo = d.colores.length ? [...d.colores, ...FLUO].slice(0, 3) : FLUO;
  const lineasCol = fluo.map((c) => legible(c, negro, 3, corr));
  const amarillo = lineasCol[0];
  const pieTinta = legible(negro, amarillo, 3, corr);
  const nombreTinta = legible(negro, lineasCol[1], 4.5, corr);
  const contrastes: Par[] = fluo.map((c, i) => ({ que: i ? `La línea ${i + 1} del titular` : "El titular", texto: lineasCol[i], fondo: negro, min: 3 }));
  contrastes.push({ que: "El precio", texto: pieTinta, fondo: amarillo, min: 3 }, { que: "El nombre del negocio", texto: nombreTinta, fondo: lineasCol[1], min: 4.5 });
  if (f === "banner") {
    const titular: TextoSpec = { x: m.x, y: 112, w: 640, h: 372, fuente: "anton", size: 112, min: 60, lh: 1.1, upper: true };
    const fotoCaja = { x: 770, y: 70, w: 380, h: 380 };
    return {
      titular, contrastes, fotoCaja,
      dibujar: (t) => (
        <div style={{ width: W, height: H, display: "flex", backgroundColor: negro, position: "relative" }}>
          <div style={{ position: "absolute", left: 0, top: 0, width: W, height: 86, backgroundColor: lineasCol[1], display: "flex" }} />
          <Logo d={d} x={m.x} y={20} h={46} />
          <Texto c={{ x: m.x + (d.logo ? 126 : 0), y: 14, w: 800, h: 60 }} t={d.negocio.toLocaleUpperCase("es-PE")} fuente="anton" size={50} color={nombreTinta} tracking={2} />
          <Lineas spec={titular} m={t} colores={lineasCol} />
          <div style={{ position: "absolute", left: 750, top: 50, width: 420, height: 420, display: "flex" }}>
            <svg width={420} height={420} viewBox="0 0 420 420"><polygon points={estrella(210, 18, 0.82)} fill={amarillo} /></svg>
          </div>
          <Foto c={fotoCaja} d={d} corr={corr} giro={-4} marco={BLANCO} radio={8} />
          <div style={{ position: "absolute", left: 0, top: 500, width: W, height: 128, backgroundColor: amarillo, display: "flex" }} />
          <Texto c={{ x: m.x, y: 500, w: 330, h: 128 }} t={d.precio} fuente="anton" size={104} color={pieTinta} />
          <Texto c={{ x: m.x + 350, y: 500, w: 740, h: 128 }} t={d.cta.toLocaleUpperCase("es-PE")} fuente="anton" size={52} color={pieTinta} align="right" />
        </div>
      ),
    };
  }
  const banda = { post: 120, historia: 0, volante: 220 }[f];
  const top = f === "historia" ? m.y : banda + 50 * k;
  const hTit = { post: 0.35, historia: 0.39, volante: 0.38 }[f] * m.h;
  const titular: TextoSpec = { x: m.x, y: top, w: m.w, h: hTit, fuente: "anton", size: { post: 150, historia: 170, volante: 250 }[f], min: { post: 70, historia: 100, volante: 140 }[f], lh: 1.1, upper: true };
  const pie = { post: 170, historia: 190, volante: 330 }[f];
  const yB = titular.y + titular.h + 30 * k;
  const yPie = f === "historia" ? m.y + m.h - pie : H - pie;
  const fotoCaja = f === "historia"
    ? { x: m.x + 90, y: yB + 30, w: m.w - 180, h: yPie - yB - 120 }
    : { x: m.x + m.w * 0.42, y: yB, w: m.w * 0.58, h: yPie - yB - 40 * k };
  const copy: TextoSpec | undefined = f === "historia" ? undefined : {
    x: m.x, y: yB, w: m.w * 0.38, h: yPie - yB - 40 * k, fuente: "interSemi", size: f === "post" ? 30 : 46, min: f === "post" ? 26 : 38, lh: 1.3,
  };
  if (copy) contrastes.push({ que: "El texto", texto: BLANCO, fondo: negro, min: 4.5 });
  const est = Math.min(fotoCaja.w, fotoCaja.h) * 1.12;
  return {
    titular, copy, copyTexto: f === "post" ? d.copyCorto : d.copy, contrastes, fotoCaja,
    dibujar: (t, c) => (
      <div style={{ width: W, height: H, display: "flex", backgroundColor: negro, position: "relative" }}>
        {banda > 0 && <div style={{ position: "absolute", left: 0, top: 0, width: W, height: banda, backgroundColor: lineasCol[1], display: "flex" }} />}
        {banda > 0 && <Logo d={d} x={m.x} y={banda * 0.2} h={banda * 0.6} />}
        {banda > 0 && <Texto c={{ x: m.x + (d.logo ? banda * 1.6 : 0), y: 0, w: m.w - (d.logo ? banda * 1.6 : 0), h: banda }} t={d.negocio.toLocaleUpperCase("es-PE")} fuente="anton" size={banda * 0.58} color={nombreTinta} tracking={2 * k} />}
        {f === "historia" && <Texto c={{ x: m.x, y: m.y - 110, w: m.w, h: 80 }} t={d.negocio.toLocaleUpperCase("es-PE")} fuente="anton" size={70} color={lineasCol[1]} tracking={2} />}
        <div style={{ position: "absolute", left: fotoCaja.x + fotoCaja.w / 2 - est / 2, top: fotoCaja.y + fotoCaja.h / 2 - est / 2, width: est, height: est, display: "flex" }}>
          <svg width={est} height={est} viewBox={`0 0 ${est} ${est}`}><polygon points={estrella(est / 2, 22, 0.84)} fill={amarillo} /></svg>
        </div>
        <Foto c={fotoCaja} d={d} corr={corr} giro={-4} radio={10 * k} />
        <Lineas spec={titular} m={t} colores={lineasCol} />
        {copy && c && <Lineas spec={copy} m={c} colores={[BLANCO]} />}
        <div style={{ position: "absolute", left: 0, top: yPie, width: W, height: H - yPie, backgroundColor: amarillo, display: "flex" }} />
        <Texto c={{ x: m.x, y: yPie, w: m.w * 0.42, h: pie }} t={d.precio} fuente="anton" size={pie * 0.72} color={pieTinta} />
        <div style={{ position: "absolute", left: m.x + m.w * 0.44, top: yPie, width: m.w * 0.56, height: pie, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "flex-end" }}>
          <Texto c={{ x: 0, y: pie * 0.16, w: m.w * 0.56, h: pie * 0.42 }} t={d.cta.toLocaleUpperCase("es-PE")} fuente="anton" size={pie * 0.34} color={pieTinta} align="right" />
          <Texto c={{ x: 0, y: pie * 0.6, w: m.w * 0.56, h: pie * 0.26 }} t={d.distrito} fuente="interBold" size={pie * 0.2} color={pieTinta} align="right" />
        </div>
      </div>
    ),
  };
}

// 3) VITRINA -------------------------------------------------------------------
function vitrina(x: Ctx): Plan {
  const { f, W, H, k, m, d, corr } = x;
  const acento = d.colores[0] ?? "#D7263D";
  const tira = CREMA;
  const precioCol = legible(acento, tira, 3, corr);
  const fondoFoto = d.colores[1] ?? "#F2D7C3";
  const contrastes: Par[] = [
    { que: "El titular", texto: INK, fondo: tira, min: 3 },
    { que: "El precio", texto: precioCol, fondo: tira, min: 3 },
    { que: "El botón", texto: legible(BLANCO, acento, 3, corr), fondo: acento, min: 3 },
  ];
  const ctaTinta = legible(BLANCO, acento, 3, corr);
  // La foto llena su zona: si vino sin recortar se usa a sangre (cover); en corrección, completa (contain).
  const FotoGrande = ({ c }: { c: Caja }) => d.recortada
    ? <div style={{ ...abs(c), backgroundColor: fondoFoto }}><Foto c={{ x: c.w * 0.06, y: c.h * 0.05, w: c.w * 0.88, h: c.h * 0.9 }} d={d} corr={corr} /></div>
    : <div style={{ ...abs(c), backgroundColor: fondoFoto }}>
        <img src={d.foto} width={c.w} height={c.h} style={{ width: c.w, height: c.h, objectFit: corr ? "contain" : "cover" }} />
      </div>;
  if (f === "banner") {
    const fotoCaja = { x: 0, y: 0, w: 560, h: 628 };
    const titular: TextoSpec = { x: 610, y: 120, w: 534, h: 262, fuente: "grotesk", size: 84, min: 44, lh: 1.0, tracking: -0.02 };
    return {
      titular, contrastes, fotoCaja,
      dibujar: (t) => (
        <div style={{ width: W, height: H, display: "flex", backgroundColor: tira, position: "relative" }}>
          <FotoGrande c={fotoCaja} />
          <Logo d={d} x={610} y={44} h={44} />
          <Texto c={{ x: 610 + (d.logo ? 120 : 0), y: 44, w: 420, h: 44 }} t={`${d.negocio} · ${d.distrito}`} fuente="interSemi" size={26} color={INK} />
          <Lineas spec={titular} m={t} colores={[INK]} />
          <Texto c={{ x: 610, y: 440, w: 240, h: 110 }} t={d.precio} fuente="grotesk" size={92} color={precioCol} />
          <Pastilla c={{ x: 860, y: 462, w: 284, h: 66 }} t={d.cta} fondo={acento} color={ctaTinta} />
        </div>
      ),
    };
  }
  const fotoH = { post: 0.46, historia: 0.5, volante: 0.44 }[f] * H;
  const fotoCaja = { x: 0, y: 0, w: W, h: fotoH };
  const y0 = fotoH + 50 * k;
  const precioH = { post: 120, historia: 170, volante: 240 }[f];
  const pie = { post: 84, historia: 110, volante: 150 }[f];
  const hTit = { post: 0.19, historia: 0.24, volante: 0.235 }[f] * H;
  const titular: TextoSpec = { x: m.x, y: y0 + 50 * k, w: m.w, h: hTit, fuente: "grotesk", size: { post: 92, historia: 150, volante: 190 }[f], min: { post: 54, historia: 76, volante: 96 }[f], lh: 1.0, tracking: -0.025 };
  const yPie = m.y + m.h - pie;
  const copy: TextoSpec | undefined = f === "historia" ? undefined : {
    x: m.x, y: titular.y + titular.h + 20 * k, w: m.w * 0.6, h: yPie - 30 * k - (titular.y + titular.h + 20 * k), fuente: "inter", size: f === "post" ? 28 : 44, min: f === "post" ? 26 : 38, lh: 1.3,
  };
  if (copy) contrastes.push({ que: "El texto", texto: INK, fondo: tira, min: 4.5 });
  return {
    titular, copy, copyTexto: f === "post" ? d.copyCorto : d.copy, contrastes, fotoCaja,
    dibujar: (t, c) => (
      <div style={{ width: W, height: H, display: "flex", backgroundColor: tira, position: "relative" }}>
        <FotoGrande c={fotoCaja} />
        <Logo d={d} x={m.x} y={f === "historia" ? m.y : m.y} h={56 * k} />
        <Texto c={{ x: m.x, y: y0, w: copy ? m.w : m.w - 440, h: 40 * k }} t={`${d.negocio} · ${d.distrito}`} fuente="interSemi" size={30 * k} color={INK} />
        <Lineas spec={titular} m={t} colores={[INK]} />
        {copy && c && <Lineas spec={copy} m={c} colores={[INK]} />}
        {copy
          ? <Texto c={{ x: m.x + m.w * 0.62, y: yPie - precioH - 30 * k, w: m.w * 0.38, h: precioH }} t={d.precio} fuente="grotesk" size={precioH * 0.9} color={precioCol} align="right" />
          : <div style={{ position: "absolute", left: m.x + m.w - 400, top: fotoH - precioH / 2, width: 400, height: precioH, borderRadius: 32, backgroundColor: tira, display: "flex", boxShadow: "0px 14px 30px rgba(0,0,0,0.18)" }}>
              <Texto c={{ x: 30, y: 0, w: 340, h: precioH }} t={d.precio} fuente="grotesk" size={precioH * 0.8} color={precioCol} align="center" />
            </div>}
        <Pastilla c={{ x: copy ? m.x + m.w * 0.5 : m.x, y: yPie, w: copy ? m.w * 0.5 : m.w, h: pie }} t={d.cta} fondo={acento} color={ctaTinta} />
      </div>
    ),
  };
}

// 4) SELLO DE OFERTA -----------------------------------------------------------
function sello(x: Ctx): Plan {
  const { f, W, H, k, m, d, corr } = x;
  const fondo = d.colores[1] ?? "#FFD23F";
  const rojo = d.colores[0] ?? "#E0182D";
  const tinta = legible(INK, fondo, 4.5, corr);
  const selloTxt = legible(BLANCO, rojo, 3, corr);
  const botonTxt = legible(fondo, INK, 3, corr);
  const contrastes: Par[] = [
    { que: "El titular", texto: tinta, fondo, min: 3 },
    { que: "El precio", texto: selloTxt, fondo: rojo, min: 3 },
    { que: "El botón", texto: botonTxt, fondo: INK, min: 3 },
  ];
  const Sello = ({ c, giro }: { c: Caja; giro: number }) => (
    <div style={{ ...abs(c), alignItems: "center", justifyContent: "center", transform: corr ? undefined : `rotate(${giro}deg)` }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: c.w, height: c.w, display: "flex" }}>
        <svg width={c.w} height={c.w} viewBox={`0 0 ${c.w} ${c.w}`}>
          <polygon points={estrella(c.w / 2, 24, 0.88)} fill={rojo} />
          <circle cx={c.w / 2} cy={c.w / 2} r={c.w * 0.38} fill="none" stroke={selloTxt} strokeWidth={c.w * 0.012} strokeDasharray={`${c.w * 0.03} ${c.w * 0.02}`} />
        </svg>
      </div>
      <div style={{ position: "absolute", left: 0, top: 0, width: c.w, height: c.w, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", fontSize: c.w * 0.09, color: selloTxt, ...css("interBold") }}>a solo</div>
        <div style={{ display: "flex", fontSize: encajar(d.precio, "grotesk", c.w * 0.3, c.w * 0.62), lineHeight: 1, color: selloTxt, ...css("grotesk") }}>{d.precio}</div>
      </div>
    </div>
  );
  if (f === "banner") {
    const titular: TextoSpec = { x: m.x, y: 110, w: 600, h: 300, fuente: "interBlack", size: 92, min: 46, lh: 1.0, tracking: -0.035 };
    const fotoCaja = { x: 700, y: 120, w: 440, h: 470 };
    return {
      titular, contrastes, fotoCaja,
      dibujar: (t) => (
        <div style={{ width: W, height: H, display: "flex", backgroundColor: fondo, position: "relative" }}>
          <Logo d={d} x={m.x} y={m.y} h={44} />
          <Texto c={{ x: m.x + (d.logo ? 120 : 0), y: m.y, w: 560, h: 44 }} t={`${d.negocio} · ${d.distrito}`} fuente="interBold" size={28} color={tinta} />
          <Lineas spec={titular} m={t} colores={[tinta]} />
          <Pastilla c={{ x: m.x, y: 488, w: 420, h: 72 }} t={d.cta} fondo={INK} color={botonTxt} />
          <Foto c={fotoCaja} d={d} corr={corr} giro={2} />
          <Sello c={{ x: 640, y: 20, w: 250, h: 250 }} giro={-10} />
        </div>
      ),
    };
  }
  const hTit = { post: 0.32, historia: 0.32, volante: 0.28 }[f] * m.h;
  const titular: TextoSpec = { x: m.x, y: m.y + 80 * k, w: m.w, h: hTit, fuente: "interBlack", size: { post: 104, historia: 150, volante: 200 }[f], min: { post: 60, historia: 80, volante: 104 }[f], lh: 1.0, tracking: -0.035, abajo: true };
  const pie = { post: 90, historia: 120, volante: 160 }[f];
  const copy: TextoSpec | undefined = f === "historia" ? undefined : {
    x: m.x, y: titular.y + titular.h + 16 * k, w: m.w, h: f === "post" ? 80 : 250, fuente: "interSemi", size: f === "post" ? 28 : 44, min: f === "post" ? 26 : 38, lh: 1.3,
  };
  const yB = (copy ? copy.y + copy.h : titular.y + titular.h) + 30 * k;
  const yPie = m.y + m.h - pie;
  const selloW = { post: 380, historia: 470, volante: 640 }[f];
  const fotoCaja = f === "historia"
    ? { x: m.x + 120, y: yB + selloW * 0.55, w: m.w - 120, h: yPie - 60 - yB - selloW * 0.55 }
    : { x: m.x + selloW * 0.75, y: yB, w: m.w - selloW * 0.75, h: yPie - 40 * k - yB };
  const selloC: Caja = f === "historia"
    ? { x: m.x - 10, y: yB - 20, w: selloW, h: selloW }
    : { x: m.x - 10 * k, y: yB + (yPie - 40 * k - yB - selloW) / 2, w: selloW, h: selloW };
  if (copy) contrastes.push({ que: "El texto", texto: tinta, fondo, min: 4.5 });
  return {
    titular, copy, copyTexto: f === "post" ? d.copyCorto : d.copy, contrastes, fotoCaja,
    dibujar: (t, c) => (
      <div style={{ width: W, height: H, display: "flex", backgroundColor: fondo, position: "relative" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: W, height: 14 * k, backgroundColor: rojo, display: "flex" }} />
        <Logo d={d} x={m.x} y={m.y} h={52 * k} />
        <Texto c={{ x: m.x + (d.logo ? 140 * k : 0), y: m.y, w: m.w, h: 52 * k }} t={`${d.negocio} · ${d.distrito}`} fuente="interBold" size={32 * k} color={tinta} />
        <Foto c={fotoCaja} d={d} corr={corr} giro={2} />
        <Lineas spec={titular} m={t} colores={[tinta]} />
        {copy && c && <Lineas spec={copy} m={c} colores={[tinta]} />}
        <Sello c={selloC} giro={-10} />
        <Pastilla c={{ x: m.x, y: yPie, w: f === "historia" ? m.w : m.w * 0.6, h: pie }} t={d.cta} fondo={INK} color={botonTxt} />
      </div>
    ),
  };
}

const MAPA: Record<string, (x: Ctx) => Plan> = { pulso, chicha, vitrina, sello };

export function plan(p: Pelea, c: Campana, f: Formato, plantilla: string, intento: number): Plan {
  const { w: W, h: H } = MEDIDAS[f];
  const fn = MAPA[plantilla] ?? MAPA[PLANTILLA_POR_ESTILO[c.estilo]] ?? pulso;
  const corr = intento >= 2;
  const d = datos(p, c);
  // La apuesta del Diseñador (intento 1) mete el copy completo en el post; si no entra, la Revisora
  // lo mide y lo rechaza, y la corrección deja solo la primera oración.
  if (!corr) d.copyCorto = d.copy;
  return fn({ f, W, H, k: f === "banner" ? 1 : W / 1080, m: marco(f), d, corr });
}
