// E5a (Empresa, Café Misti con logo y colores, 2 grupos) y E5b (Agencia, 3 grupos, enjambre y mapa de calor), en escritorio.
// Uso: node e5.mjs a|b    (FOTO_CAFE=/ruta/foto.jpg, LOGO=/ruta/logo.png para cambiarlos)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { navegador, contexto, grabar, armar, clic, ir, mover, teclear, esperar, azar, BASE, RAW, VIDEO } from "./lib.mjs";

const modo = process.argv[2] || "a";
const FOTO_CAFE = path.resolve(process.env.FOTO_CAFE || path.join(VIDEO, "assets/cafe-provisional.jpg"));
const LOGO = path.resolve(process.env.LOGO || path.join(VIDEO, "assets/cafe-misti-logo.png"));
const CAFE = { nombre: "Café Misti", rubro: "Café", producto: "Café pasado de altura", precio: "8", distrito: "Yanahuara" };

const browser = await navegador();
const page = await (await contexto(browser, "escritorio")).newPage();

async function escribir(loc, texto) { await clic(page, loc); await esperar(azar(150, 300)); await teclear(page, texto); await esperar(azar(300, 600)); }
const siguiente = async () => { await clic(page, page.getByRole("button", { name: "Siguiente" })); await esperar(900); };
async function subir(loc, archivo) { const fc = page.waitForEvent("filechooser"); await clic(page, loc); await (await fc).setFiles(archivo); }

/** Llena el Pedido de escritorio y lanza la pelea. Devuelve el id. */
async function pedido(plan, grupos, brief) {
  await clic(page, page.getByRole("radio", { name: plan })); await esperar(700);
  await subir(page.getByText("Galería", { exact: true }), FOTO_CAFE); await esperar(3200);
  await escribir(page.locator("#campo-nombre"), CAFE.nombre); await siguiente();
  await clic(page, page.getByRole("group", { name: "Rubro" }).getByRole("button", { name: CAFE.rubro, exact: true })); await esperar(400);
  await escribir(page.locator("#campo-que"), CAFE.producto); await siguiente();
  await escribir(page.locator("#campo-precio"), CAFE.precio); await siguiente();
  await escribir(page.locator("#campo-distrito"), CAFE.distrito); await siguiente();
  await clic(page, page.getByRole("radio", { name: /Más clientes/ })); await esperar(500); await siguiente();
  // Marca: logo propio y colores (la paleta no trae café/crema: oscuro + blanco son los más cercanos).
  await subir(page.getByText("Subir logo"), LOGO); await esperar(1200);
  for (const c of ["#221b2e", "#ffffff", "#ffc928", "#e5243f"]) {
    const b = page.getByRole("button", { name: `Color ${c}` });
    if (c === "#ffc928" || c === "#e5243f") { if ((await b.getAttribute("aria-pressed")) !== "true") continue; }
    await clic(page, b); await esperar(450);
  }
  await esperar(600); await siguiente();
  for (let i = 0; i < grupos.length; i++) {
    await clic(page, page.getByRole("button", { name: "+ Agregar grupo de clientes" })); await esperar(400);
    await escribir(page.getByLabel(`Grupo ${i + 1}`, { exact: true }), grupos[i]);
  }
  if (plan === "Agencia") {
    const pesos = page.locator('input[type="range"]');
    await ir(page, pesos.first()); await pesos.first().fill("60"); await esperar(500);
  }
  await esperar(500); await siguiente();
  if (brief) { await escribir(page.locator("#campo-brief"), brief); await siguiente(); }
  await esperar(2500);
  const resp = page.waitForResponse((r) => r.url().endsWith("/api/peleas") && r.request().method() === "POST", { timeout: 90_000 });
  await clic(page, page.getByRole("button", { name: "Empezar la pelea" }));
  const { id } = await (await resp).json();
  if (!id) throw new Error("No se creó la pelea");
  await page.waitForURL(/\/pelea\//);
  return id;
}

async function esperarLista(id) {
  for (let i = 0; i < 200; i++) {
    const p = await (await fetch(`${BASE}/api/peleas/${id}`)).json();
    if (p.estado === "lista") return;
    if (p.estado === "fallida") throw new Error(`pelea ${id} fallida`);
    await esperar(2000);
  }
  throw new Error("la pelea no terminó");
}

function unir(nombre, partes) {
  const lista = path.join(RAW, `.cuadros/${nombre}.txt`);
  fs.writeFileSync(lista, partes.map((p) => `file '${p}'`).join("\n"));
  const tmp = path.join(RAW, `${nombre}.tmp.mp4`);
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", lista, "-c", "copy", "-movflags", "+faststart", tmp], { stdio: "inherit" });
  if (r.status !== 0) throw new Error("ffmpeg falló uniendo " + nombre);
  fs.renameSync(tmp, path.join(RAW, `${nombre}.mp4`));
  partes.forEach((p) => fs.rmSync(p));
}

await page.goto(BASE, { waitUntil: "networkidle" });
await esperar(1000);

if (modo === "a") {
  // Parte 1: el Pedido en modo Empresa hasta que arranca la pelea.
  const g1 = await grabar(page, "E5a-1");
  await mover(page, 870, 500, 500); await esperar(1200);
  const id = await pedido("Empresa", ["Oficinistas", "Turistas"]);
  await esperar(4000);
  await g1.parar();
  await esperarLista(id);
  // Parte 2: el Resultado con la marca (logo y colores) en las piezas.
  await page.goto(`${BASE}/resultado/${id}`, { waitUntil: "networkidle" });
  await esperar(1500);
  const g2 = await grabar(page, "E5a-2");
  await mover(page, 900, 450, 600); await esperar(2500);
  const carrusel = page.locator('[aria-label="Tus piezas"]');
  await page.evaluate(() => document.querySelector('[aria-label="Tus piezas"]').scrollIntoView({ behavior: "smooth", block: "center" }));
  await esperar(1500);
  for (const n of ["historia", "banner", "volante", "post"]) {
    const b = carrusel.getByRole("button", { name: new RegExp(n, "i") });
    if (await b.count()) { await clic(page, b.first()); await esperar(2200); }
  }
  await ir(page, carrusel.locator("li").first()); await esperar(1500);
  await g2.parar();
  const p1 = armar("E5a-1"), p2 = armar("E5a-2");
  const d1 = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p1]).stdout.toString().trim();
  unir("E5a", [p1, p2]);
  fs.writeFileSync(path.join(RAW, "E5a.json"), JSON.stringify({ id, corte_resultado_s: +(+d1).toFixed(2), nota: "Parte 1: Pedido en modo Empresa. Parte 2 (desde corte): Resultado con logo y colores." }, null, 2));
  console.log("E5a listo", id);
} else {
  // E5b: Pedido en modo Agencia y el Cuarto de Guerra en vivo con el enjambre.
  const g = await grabar(page, "E5b");
  await mover(page, 870, 500, 500); await esperar(1000);
  const id = await pedido("Agencia", ["Oficinistas", "Turistas", "Estudiantes"], "Subir las ventas del desayuno entre 7 y 10 de la mañana sin bajar el precio.");
  const marcas = { id, pelea_inicio_s: +g.ahora().toFixed(2) };
  const panel = page.locator("#panel-jurado");
  let fin = null;
  const limite = Date.now() + 300_000;
  while (Date.now() < limite) {
    const e = await page.evaluate(() => {
      const t = document.getElementById("panel-jurado")?.textContent ?? "";
      const m = t.match(/(\d+)\s*de\s*(\d+)\s*opinaron/);
      return { evaluados: m ? +m[1] : 0, total: m ? +m[2] : 0, lista: !!document.querySelector('a[href*="/resultado/"]') };
    }).catch(() => ({}));
    if (e.evaluados > 0 && !marcas.enjambre_inicio_s) marcas.enjambre_inicio_s = +g.ahora().toFixed(2);
    if (e.total && e.evaluados >= e.total && !marcas.enjambre_completo_s) marcas.enjambre_completo_s = +g.ahora().toFixed(2);
    if (e.lista && !fin) { marcas.final_s = +g.ahora().toFixed(2); fin = Date.now() + 6000; }
    if (fin && Date.now() > fin) break;
    if (e.evaluados > 0 && !marcas.caja_enjambre) {
      const b = await panel.locator("div.rounded-\\[22px\\]").first().boundingBox().catch(() => null);
      if (b) marcas.caja_enjambre = { x: Math.round(b.x * 1.1), y: Math.round(b.y * 1.1), w: Math.round(b.width * 1.1), h: Math.round(b.height * 1.1) };
    }
    if (e.lista) { await esperar(1600); await ir(page, page.getByRole("link", { name: "Ver mi campaña" }), 900); } // la barra entra animada
    else if (e.evaluados > 0) { const b = await panel.boundingBox(); if (b) await mover(page, b.x + b.width * azar(0.3, 0.7), b.y + azar(120, 330)); }
    else await mover(page, azar(700, 1100), azar(250, 500));
    await esperar(azar(700, 1400));
  }
  await g.parar();
  fs.writeFileSync(path.join(RAW, "E5b.marcas.json"), JSON.stringify(marcas, null, 2));
  console.log("E5b:", armar("E5b"), marcas);
}
await browser.close();
