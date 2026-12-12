// Chequeo del render: genera todas las piezas de una pelea de ejemplo y verifica chequeoPieza.
// Uso: npx tsx scripts/render-check.ts [carpeta-salida] [id-plantilla]
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import assert from "assert";
import { Resvg } from "@resvg/resvg-js";
import type { Campana, Formato, Pelea } from "../lib/types";
import { PLANTILLAS, chequeoPieza, paqueteZip, renderPieza, reportePdf, textosTxt, volantePdf } from "../lib/render";

const OUT = process.argv[2] ?? "/tmp/render-out";
const SOLO = process.argv[3]; // opcional: solo una plantilla (id)
mkdirSync(OUT, { recursive: true });

// Foto de prueba: el vaso de jugo de public/ejemplo, recortado (PNG transparente) y como "foto" 4:3 con fondo.
const svg = readFileSync(path.join(process.cwd(), "public/ejemplo/jugo.svg"), "utf8");
const png = (s: string, w: number) => "data:image/png;base64," + Buffer.from(new Resvg(s, { fitTo: { mode: "width", value: w } }).render().asPng()).toString("base64");
const recortada = png(svg, 600);
const conFondo = png(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
  <rect width="1200" height="900" fill="#c9a27e"/><rect y="560" width="1200" height="340" fill="#8a5a3b"/>
  <g transform="translate(330 60) scale(0.95)">${svg.replace(/<\/?svg[^>]*>/g, "")}</g></svg>`, 1200);

const campana = (titular: string, estilo: Campana["estilo"]): Campana => ({
  id: "c1", creativo: "Lucho", estilo, concepto: "Desayuno rápido de barrio", titular,
  copy: "Papaya recién licuada, sin azúcar añadida y servida en dos minutos. Pasa antes del trabajo y llévate tu jugo con la cañita de siempre.",
  cta: "Pide el tuyo hoy", visual: "", elo: 1264, estado: "ganadora",
});

const corta = campana("Papaya fresca, mañana feliz", "humor");
const larga = campana("Tu jugo de papaya bien helado te espera cada mañana", "humor");

const pelea: Pelea = {
  id: "demo-render", plan: "agencia", estado: "lista", creada: "2026-12-12T08:00:00.000Z",
  foto: recortada, fotoRecortada: true,
  negocio: { nombre: "Juguería Doña Rosa", rubro: "Jugos", producto: "Jugo de papaya", precio: "S/ 6", distrito: "Comas", objetivo: "mas_clientes" },
  jurados: [
    { id: "j1", nombre: "Carmen Quispe", edad: 52, distrito: "Comas", perfil: "", valora: "", rechaza: "", evidencia: { texto: "" }, color: "#f90" },
    { id: "j2", nombre: "Jhonatan Ríos", edad: 24, distrito: "Comas", perfil: "", valora: "", rechaza: "", evidencia: { texto: "" }, color: "#09f" },
    { id: "j3", nombre: "Lucía Ñahui", edad: 35, distrito: "Comas", perfil: "", valora: "", rechaza: "", evidencia: { texto: "" }, color: "#0a5" },
  ],
  campanas: [
    { ...corta },
    { ...campana("Dos jugos por S/ 10 hasta las 9", "oferta"), id: "c2", elo: 1218, estado: "finalista" },
    { ...campana("El jugo que tu abuela aprobaría", "barrio"), id: "c3", elo: 1150, estado: "eliminada" },
  ],
  votos: [
    { ronda: 1, a: "c1", b: "c3", ganadora: "c1", jurado: "j1", razon: "Me habla de la mañana y del precio claro, así sí paso antes de la chamba.", evidencia: "" },
    { ronda: 3, a: "c1", b: "c2", ganadora: "c1", jurado: "j2", razon: "Se ve fresco y rápido; la oferta suena a que bajaron la calidad.", evidencia: "" },
    { ronda: 3, a: "c1", b: "c2", ganadora: "c2", jurado: "j3", razon: "Prefiero ahorrar, dos jugos por diez me conviene con mi hija.", evidencia: "" },
  ],
  piezas: [], ganadora: "c1", alternativa: "c2",
  segmentos: [{ id: "s1", nombre: "Madrugadores", peso: 0.6 }, { id: "s2", nombre: "Estudiantes", peso: 0.4 }],
  enjambre: [
    { segmento: "s1", campana: "c1", votos: 82 }, { segmento: "s1", campana: "c2", votos: 38 },
    { segmento: "s2", campana: "c2", votos: 51 }, { segmento: "s2", campana: "c1", votos: 29 },
  ],
  reporte: {
    porQueGano: "Conecta con quien sale temprano: promete rapidez y frescura, y el precio se ve de lejos. Los compradores mayores confiaron en que es fruta del día.",
    porQuePerdieron: [
      { campana: "c2", motivo: "La oferta atrajo a estudiantes, pero a los clientes de siempre les sonó a jugo aguado." },
      { campana: "c3", motivo: "Simpática, pero no decía el precio ni la hora; nadie supo cuándo ir." },
    ],
    cuandoPublicar: "Publica la historia a las 6:30 a. m. de lunes a sábado y el post el domingo en la noche.",
    riesgos: ["Si el precio sube, cambia el volante antes de pegarlo.", "Los estudiantes prefieren la oferta 2×1."],
  },
};

const FORMATOS: Formato[] = ["post", "historia", "banner", "volante"];

async function main() {
  const problemas: string[] = [];
  for (const recorte of [true, false]) {
    const p = { ...pelea, foto: recorte ? recortada : conFondo, fotoRecortada: recorte };
    for (const pl of PLANTILLAS.filter((x) => !SOLO || x.id === SOLO)) for (const f of FORMATOS) for (const intento of [1, 2]) {
      for (const [nombre, c] of [["corta", corta], ["larga", larga]] as const) {
        if (!recorte && nombre === "corta") continue; // con foto sin recortar basta el titular largo
        const t0 = Date.now();
        const buf = await renderPieza(p, c, f, pl.id, intento);
        const a = await renderPieza(p, c, f, pl.id, intento);
        assert(buf.equals(a), "el render no es determinista");
        const file = `${pl.id}-${f}-i${intento}-${nombre}${recorte ? "" : "-foto"}.png`;
        writeFileSync(path.join(OUT, file), buf);
        const ch = await chequeoPieza(p, c, f, pl.id, intento);
        console.log(`${file.padEnd(40)} ${String(Date.now() - t0).padStart(5)}ms  ${ch.length ? ch.join(" | ") : "ok"}`);
        // Coherencia: titular largo en historia/banner falla en intento 1 y pasa en intento 2.
        if (nombre === "larga" && (f === "historia" || f === "banner") && intento === 1 && !ch.some((x) => x.includes("titular")))
          problemas.push(`${file}: el intento 1 con titular largo debió fallar`);
        if (intento === 2 && ch.length) problemas.push(`${file}: el intento 2 debió pasar (${ch.join("; ")})`);
      }
    }
  }
  // Plan Empresa: colores y logo de marca.
  const logo = png(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="100"><rect width="240" height="100" rx="20" fill="#0B3D2E"/><text x="120" y="64" font-size="44" text-anchor="middle" fill="#fff" font-family="sans-serif" font-weight="bold">CAFÉ</text></svg>`, 240);
  const empresa: Pelea = { ...pelea, plan: "empresa", marca: { logo, colores: ["#0B3D2E", "#F4C430"] } };
  for (const pl of PLANTILLAS) for (const intento of [1, 2]) {
    writeFileSync(path.join(OUT, `marca-${pl.id}-post-i${intento}.png`), await renderPieza(empresa, corta, "post", pl.id, intento));
    const ch = await chequeoPieza(empresa, corta, "post", pl.id, intento);
    console.log(`marca-${pl.id}-post-i${intento}`.padEnd(40), ch.length ? ch.join(" | ") : "ok");
    if (intento === 2 && ch.length) problemas.push(`marca ${pl.id}: el intento 2 debió pasar`);
  }

  writeFileSync(path.join(OUT, "pelea.json"), JSON.stringify(pelea)); // para probar las rutas HTTP copiándola a .data/
  writeFileSync(path.join(OUT, "volante.pdf"), await volantePdf(pelea));
  writeFileSync(path.join(OUT, "reporte.pdf"), await reportePdf(pelea));
  writeFileSync(path.join(OUT, "textos.txt"), textosTxt(pelea));
  writeFileSync(path.join(OUT, "pulso.zip"), await paqueteZip(pelea));
  console.log(`\nSalida en ${OUT}`);
  if (problemas.length) { console.error("\nFALLAS:\n" + problemas.join("\n")); process.exit(1); }
  console.log("Todo coherente.");
}
main();
