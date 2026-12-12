// E4 (celular): Resultado de la pelea de E2/E3: carrusel de piezas y "Compartir por WhatsApp".
// Uso: node e4.mjs [id]   (por defecto el id de build/raw/pelea.json)
import fs from "node:fs";
import path from "node:path";
import { navegador, contexto, prepararMarco, grabar, armar, tocar, deslizar, esperar, BASE, RAW } from "./lib.mjs";

const id = process.argv[2] || JSON.parse(fs.readFileSync(path.join(RAW, "pelea.json"), "utf8")).id;
const browser = await navegador();
await prepararMarco(browser);
const ctx = await contexto(browser, "celular");
// Nada sale a internet: WhatsApp se intercepta y se guarda a dónde iba.
let destino = null;
await ctx.route(/wa\.me|whatsapp\.com/, (r) => { destino = r.request().url(); r.fulfill({ status: 204, body: "" }); });
const page = await ctx.newPage();
page.on("popup", (p) => { destino ??= p.url(); setTimeout(() => p.close().catch(() => {}), 500); });
await page.goto(`${BASE}/resultado/${id}`, { waitUntil: "networkidle" });
await esperar(1500);
const g = await grabar(page, "E4", { maxWidth: 860, maxHeight: 1862 });
await esperar(2800);
await deslizar(page, 300, 620, 0, -190, 650);     // sube la página hasta el carrusel
await esperar(1600);
const CAR = '[aria-label="Tus piezas"] ul';
for (let i = 0; i < 3; i++) { await deslizar(page, 320, 470, -260, 0, 420, CAR); await esperar(1900); }
for (let i = 0; i < 3; i++) { await deslizar(page, 80, 470, 260, 0, 380, CAR); await esperar(450); }
await esperar(1000);
const t = g.ahora();
await tocar(page, page.getByRole("button", { name: "Compartir por WhatsApp" }));
await esperar(1800);
await g.parar();
fs.writeFileSync(path.join(RAW, "E4.compartir.json"), JSON.stringify({ toque_whatsapp_s: +t.toFixed(2), destino_interceptado: destino,
  nota: "Chrome sin navigator.share: la app abre wa.me con el texto; se interceptó (no salió a internet)." }, null, 2));
await browser.close();
console.log("E4:", armar("E4", { modo: "celular" }), destino);
