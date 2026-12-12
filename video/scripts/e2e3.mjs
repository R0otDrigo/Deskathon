// E2 (celular, Pedido) y E3 (escritorio, Cuarto de Guerra en vivo de la MISMA pelea).
// Uso: node e2e3.mjs   (FOTO=/ruta/foto.jpg para la foto real; RECORTE=1|0 fuerza el recorte de fondo)
import fs from "node:fs";
import path from "node:path";
import { navegador, contexto, prepararMarco, grabar, armar, tocar, teclear, mover, ir, esperar, azar, BASE, FOTO, RAW } from "./lib.mjs";

const NEGOCIO = { nombre: "Jugos Doña Rosmeri", rubro: "Jugos", producto: "Jugo de papaya con naranja", precio: "6", distrito: "Cercado de Arequipa", objetivo: "Más clientes" };

const browser = await navegador();
await prepararMarco(browser);
const cel = await (await contexto(browser, "celular")).newPage();
const esc = await (await contexto(browser, "escritorio")).newPage();
await esc.goto("about:blank");

// ---------------- E2: Pedido en el celular ----------------
await cel.goto(BASE, { waitUntil: "networkidle" });
await esperar(1200);
const g2 = await grabar(cel, "E2", { maxWidth: 860, maxHeight: 1862 });
await esperar(1800);
const fc = cel.waitForEvent("filechooser");
await tocar(cel, cel.getByText("Galería", { exact: true }));
await esperar(500);
await (await fc).setFiles(FOTO);
await esperar(3500);

const siguiente = () => tocar(cel, cel.getByRole("button", { name: "Siguiente" }));
await tocar(cel, cel.locator("#campo-nombre"));
await teclear(cel, NEGOCIO.nombre);
await esperar(600); await siguiente(); await esperar(900);

await tocar(cel, cel.getByRole("group", { name: "Rubro" }).getByRole("button", { name: NEGOCIO.rubro, exact: true }));
await esperar(500);
await tocar(cel, cel.locator("#campo-que"));
await teclear(cel, NEGOCIO.producto);
await esperar(600); await siguiente(); await esperar(900);

await tocar(cel, cel.locator("#campo-precio"));
await teclear(cel, NEGOCIO.precio);
await esperar(1000); await siguiente(); await esperar(900);

await tocar(cel, cel.locator("#campo-distrito"));
await teclear(cel, NEGOCIO.distrito);
await esperar(800); await siguiente(); await esperar(900);

await tocar(cel, cel.getByRole("radio", { name: new RegExp(NEGOCIO.objetivo) }));
await esperar(700); await siguiente(); await esperar(2200);

const respuesta = cel.waitForResponse((r) => r.url().endsWith("/api/peleas") && r.request().method() === "POST", { timeout: 90_000 });
await tocar(cel, cel.getByRole("button", { name: "Empezar la pelea" }));
const r = await respuesta;
const { id } = await r.json();
if (!id) throw new Error(`No se creó la pelea: ${r.status()}`);
fs.writeFileSync(path.join(RAW, "pelea.json"), JSON.stringify({ id, url: `${BASE}/pelea/${id}`, resultado: `${BASE}/resultado/${id}`, foto: FOTO, negocio: NEGOCIO }, null, 2));
console.log("pelea", id);

// ---------------- E3 arranca ya, en paralelo ----------------
const e3 = grabarE3(id);
await cel.waitForURL(/\/pelea\//, { timeout: 30_000 });
await esperar(3500);
await g2.parar();
await cel.context().close();
console.log("E2:", armar("E2", { modo: "celular" }));
await e3;
await browser.close();

async function grabarE3(id) {
  await esc.goto(`${BASE}/pelea/${id}`, { waitUntil: "domcontentloaded" });
  await esperar(400);
  const g = await grabar(esc, "E3");
  await mover(esc, 900, 420, 600);
  const marcas = {};
  let fin = null, scrollArriba = false;
  const limite = Date.now() + 300_000;

  // Estado de la pantalla y cajas (px del video 1920×1080).
  const leer = () => esc.evaluate(() => {
    const k = 1.1;
    const caja = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); const x = Math.max(0, b.x), y = Math.max(0, b.y);
      const w = Math.min(innerWidth, b.right) - x, h = Math.min(innerHeight, b.bottom) - y;
      return w > 0 && h > 0 ? { x: Math.round(x * k), y: Math.round(y * k), w: Math.round(w * k), h: Math.round(h * k) } : null; };
    const ring = document.querySelector('section[aria-label="Lo que pasa ahora"]');
    const jur = document.getElementById("panel-jurado");
    const equipo = document.getElementById("panel-equipo");
    const tablero = document.querySelector('ol[aria-label="Campañas ordenadas por puntaje"]');
    const vis = (el) => el.getClientRects().length > 0;
    const figs = [...document.querySelectorAll("figure")].filter(vis);
    const sello = figs.flatMap((f) => [...f.querySelectorAll("span")]).find((s) => s.textContent.trim() === "Rechazada" && s.className.includes("text-xl"));
    const corregida = figs.find((f) => f.textContent.includes("Corregida. Antes:"));
    const taller = figs[0]?.parentElement;
    return {
      investigadora: !!ring && ring.textContent.includes("Invés") && ring.querySelectorAll("li").length >= 2,
      jurados: jur ? jur.querySelectorAll("details").length : 0,
      evidencia: !!equipo && /http|www|\.pe|\.com/.test(equipo.textContent),
      duelo: !!ring && ring.textContent.includes("vs") && ring.textContent.includes("duelo"),
      voto: !!ring && ring.textContent.includes("Me quedo con la"),
      sello: !!sello, corregida: !!corregida, piezas: figs.length > 0,
      lista: !!document.querySelector('a[href*="/resultado/"]'),
      cajas: { ring: caja(ring), jurado: caja(jur), equipo: caja(equipo), tablero: caja(tablero),
        sello: caja(sello?.closest("figure")), corregida: caja(corregida), piezas: caja(taller) },
    };
  });
  const marcar = (clave, t, cajas) => { if (!marcas[clave]) { marcas[clave] = { t: +t.toFixed(2), cajas }; console.log("marca", clave, marcas[clave].t); } };

  // Sondeo de marcas cada 250 ms (en paralelo al cursor).
  let ultimo = null;
  const sondeo = (async () => {
    while (!fin && Date.now() < limite) {
      const t = g.ahora();
      const e = await leer().catch(() => null);
      if (e) {
        ultimo = e;
        if (e.investigadora) marcar("a_investigadora_hallazgos", t, { ring: e.cajas.ring, equipo: e.cajas.equipo });
        if (e.jurados >= 3) marcar("a_jurados_y_evidencia", t, { jurado: e.cajas.jurado, equipo: e.cajas.equipo, ring: e.cajas.ring });
        if (e.duelo) marcar("b_duelo_inicio", t, { ring: e.cajas.ring, tablero: e.cajas.tablero });
        if (e.voto) marcar("b_duelo_voto", t, { ring: e.cajas.ring, tablero: e.cajas.tablero });
        if (e.sello) marcar("c_rechazada", t, { pieza: e.cajas.sello, piezas: e.cajas.piezas });
        if (e.corregida) marcar("c_corregida", t, { pieza: e.cajas.corregida, piezas: e.cajas.piezas });
        if (e.lista) marcar("final_ganadora", t, { ring: e.cajas.ring, tablero: e.cajas.tablero });
      }
      await esperar(250);
    }
  })();

  // Cursor: va hacia lo importante según lo que pasa.
  while (Date.now() < limite) {
    const e = ultimo;
    if (e?.lista) {
      if (!scrollArriba) { scrollArriba = true; await esc.evaluate(() => scrollTo({ top: 0, behavior: "smooth" })); await esperar(1200); }
      if (!fin) fin = Date.now() + 6500; // a los 8 s la app lleva sola al Resultado
    }
    const c = ultimo?.cajas ?? {};
    const k = 1 / 1.1;
    const hacia = async (b, fx = 0.5, fy = 0.5) => b && mover(esc, (b.x + b.w * (fx + azar(-0.15, 0.15))) * k, (b.y + Math.min(b.h, 900) * (fy + azar(-0.15, 0.15))) * k);
    if (e?.lista) await ir(esc, esc.getByRole("link", { name: "Ver mi campaña" }), 900);
    else if (e?.sello || e?.corregida) await hacia(c.sello || c.corregida || c.piezas, 0.5, 0.5);
    else if (e?.piezas) await hacia(c.piezas, azar(0.2, 0.8), 0.5);
    else if (e?.voto || e?.duelo) await hacia(Math.random() < 0.7 ? c.ring : c.tablero, azar(0.25, 0.75), 0.55);
    else if (e?.jurados) await hacia(Math.random() < 0.5 ? c.jurado : c.ring, 0.5, 0.35);
    else await hacia(c.ring || c.equipo, 0.4, 0.4);
    await esperar(azar(900, 1800));
    if (fin && Date.now() > fin) break;
  }
  fin ??= Date.now();
  await sondeo;
  await g.parar();
  fs.writeFileSync(path.join(RAW, "E3.marcas.json"), JSON.stringify({ nota: "t en segundos del clip E3; cajas en px de 1920×1080 (x,y,w,h), medidas en ese instante", marcas }, null, 2));
  console.log("E3:", armar("E3"));
}
