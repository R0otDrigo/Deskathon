// Utilidades de grabación: navegador, captura por CDP (screencast JPEG 92 con su hora real),
// cursor/toque visibles, tecleo humano y armado del .mp4 a 30 fps constante con ffmpeg.
import { chromium } from "playwright-core";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const VIDEO = path.resolve(AQUI, "..");
export const RAW = path.join(VIDEO, "build/raw");
export const BASE = process.env.BASE || "http://localhost:3000";
export const CHROME = process.env.CHROME || "/home/rodx/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";
export const FOTO = path.resolve(process.env.FOTO || path.join(VIDEO, "assets/jugo-provisional.jpg"));

// 1745×982 a 1.1 = 1920×1080 (zoom 110 %).
export const ESCRITORIO = { viewport: { width: 1745, height: 982 }, deviceScaleFactor: 1.1, locale: "es-PE" };
export const CELULAR = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "es-PE",
  userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36" };

export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
export const azar = (a, b) => a + Math.random() * (b - a);
fs.mkdirSync(RAW, { recursive: true });

export function navegador() {
  // Sin OOPIF: con zoom, los iframes de otro origen salían a escala equivocada en la captura.
  return chromium.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars", "--disable-features=Translate,IsolateOrigins,site-per-process", "--disable-site-isolation-trials"] });
}

// ---------- Cursor (escritorio) y toque (celular), dibujados dentro de la página ----------
const SCRIPT_CURSOR = `(() => {
  if (window !== top) return; // un solo cursor, en la página de arriba
  window.__curA = (x, y) => { const c = document.getElementById('__cur'); if (c) { c.style.left = x + 'px'; c.style.top = y + 'px'; } sessionStorage.__cur = JSON.stringify([x, y]); };
  window.__curClic = (on, x, y) => { const c = document.getElementById('__cur'); c && c.classList.toggle('on', on); if (on) { const o = document.createElement('div'); o.className = '__onda'; o.style.left = x + 'px'; o.style.top = y + 'px'; document.body.appendChild(o); setTimeout(() => o.remove(), 600); } };
  const css = '#__cur{position:fixed;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgba(255,255,255,.92);border:3px solid #111;box-shadow:0 2px 10px rgba(0,0,0,.45);z-index:2147483647;pointer-events:none;transition:transform .12s}'
    + '#__cur.on{transform:scale(.75)}.__onda{position:fixed;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;border:4px solid #ff3d6e;z-index:2147483646;pointer-events:none;animation:__o .5s ease-out forwards}'
    + '@keyframes __o{from{transform:scale(.3);opacity:1}to{transform:scale(1.3);opacity:0}}';
  const poner = () => {
    if (document.getElementById('__cur') || !document.body) return;
    const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
    const c = document.createElement('div'); c.id = '__cur'; document.body.appendChild(c);
    const p = JSON.parse(sessionStorage.__cur || '[960,540]'); c.style.transform = ''; c.style.left = p[0] + 'px'; c.style.top = p[1] + 'px';
  };
  addEventListener('mousemove', (e) => { poner(); const c = document.getElementById('__cur'); c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; sessionStorage.__cur = JSON.stringify([e.clientX, e.clientY]); }, true);
  addEventListener('mousedown', (e) => { const c = document.getElementById('__cur'); c && c.classList.add('on'); const o = document.createElement('div'); o.className = '__onda'; o.style.left = e.clientX + 'px'; o.style.top = e.clientY + 'px'; document.body.appendChild(o); setTimeout(() => o.remove(), 600); }, true);
  addEventListener('mouseup', () => { const c = document.getElementById('__cur'); c && c.classList.remove('on'); }, true);
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', poner) : poner();
})();`;

const SCRIPT_TOQUE = `(() => {
  if (window !== top) return;
  const css = '.__dedo{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.55);border:3px solid rgba(20,20,20,.55);box-shadow:0 2px 12px rgba(0,0,0,.35);z-index:2147483647;pointer-events:none;transition:transform .18s ease-out,opacity .3s}';
  const poner = () => { if (document.getElementById('__tcss')) return; const s = document.createElement('style'); s.id = '__tcss'; s.textContent = css; document.head.appendChild(s); };
  window.__dedo = (x, y) => { poner(); const d = document.createElement('div'); d.className = '__dedo'; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.transform = 'scale(1.6)'; d.style.opacity = '0'; document.body.appendChild(d);
    requestAnimationFrame(() => { d.style.transform = 'scale(1)'; d.style.opacity = '1'; }); return d; };
  window.__dedoFuera = () => document.querySelectorAll('.__dedo').forEach((d) => { d.style.transform = 'scale(.6)'; d.style.opacity = '0'; setTimeout(() => d.remove(), 350); });
  window.__dedoA = (x, y) => document.querySelectorAll('.__dedo').forEach((d) => { d.style.left = x + 'px'; d.style.top = y + 'px'; });
})();`;

export async function conCursor(ctx) { await ctx.addInitScript(SCRIPT_CURSOR); }
export async function conToque(ctx) { await ctx.addInitScript(SCRIPT_TOQUE); }

const suave = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2); // ease-in-out
const pos = new WeakMap();
/** Páginas con iframes: el cursor se dibuja a mano (los eventos del ratón no llegan a la página de arriba). */
export const manual = new WeakSet();

/** Mueve el cursor por una curva suave (ease-in-out, leve arco) hasta (x, y) en px CSS. */
export async function mover(page, x, y, ms) {
  const [x0, y0] = pos.get(page) || [960, 540];
  const d = Math.hypot(x - x0, y - y0);
  ms ??= Math.min(1100, 350 + d * 0.9);
  const pasos = Math.max(8, Math.round(ms / 16));
  const arco = (Math.random() - 0.5) * Math.min(120, d * 0.18);
  const nx = -(y - y0) / (d || 1), ny = (x - x0) / (d || 1);
  for (let i = 1; i <= pasos; i++) {
    const t = suave(i / pasos), b = Math.sin(Math.PI * t) * arco;
    const px = x0 + (x - x0) * t + nx * b, py = y0 + (y - y0) * t + ny * b;
    await page.mouse.move(px, py);
    if (manual.has(page)) await page.evaluate(([a, b]) => window.__curA?.(a, b), [px, py]);
    await esperar(ms / pasos - 4);
  }
  pos.set(page, [x, y]);
}
export async function caja(loc) { await loc.scrollIntoViewIfNeeded().catch(() => {}); return loc.boundingBox(); }
/** Lleva el cursor al centro (aprox.) de un elemento. */
export async function ir(page, loc, ms) {
  const b = await caja(loc);
  await mover(page, b.x + b.width * azar(0.42, 0.58), b.y + b.height * azar(0.4, 0.6), ms);
  return b;
}
export async function clic(page, loc, ms) {
  await ir(page, loc, ms);
  await esperar(azar(120, 220));
  const [cx, cy] = pos.get(page);
  if (manual.has(page)) await page.evaluate(([a, b]) => window.__curClic?.(true, a, b), [cx, cy]);
  await page.mouse.down(); await esperar(90); await page.mouse.up();
  if (manual.has(page)) await page.evaluate(() => window.__curClic?.(false));
}
/** Toque en celular: aparece el dedo, toca de verdad y se va. */
export async function tocar(page, loc) {
  const b = await caja(loc);
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.evaluate(([x, y]) => window.__dedo(x, y), [x, y]);
  await esperar(280);
  await page.touchscreen.tap(x, y);
  await esperar(160);
  await page.evaluate(() => window.__dedoFuera());
}
/** Teclea a velocidad humana (90–140 ms por carácter, con pausas ocasionales). */
export async function teclear(page, texto) {
  for (const ch of texto) {
    await page.keyboard.type(ch);
    await esperar(azar(90, 140) + (ch === " " && Math.random() < 0.3 ? azar(60, 160) : 0));
  }
}

// ---------- Captura por CDP ----------
/** Empieza a capturar cuadros JPEG 92 con su hora real. Devuelve { ahora(), parar() }. */
export async function grabar(page, nombre, { maxWidth = 1920, maxHeight = 1080 } = {}) {
  const dir = path.join(RAW, ".cuadros", nombre);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const cuadros = [];
  let n = 0;
  cdp.on("Page.screencastFrame", (f) => {
    const file = path.join(dir, `${String(n++).padStart(6, "0")}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, "base64"));
    cuadros.push({ file, t: f.metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth, maxHeight, everyNthFrame: 1 });
  const t0 = Date.now() / 1000;
  return {
    dir, cuadros, t0,
    /** Segundos desde el primer cuadro (tiempo del clip). */
    ahora: () => Date.now() / 1000 - (cuadros[0]?.t ?? t0),
    async parar() {
      await esperar(150);
      await cdp.send("Page.stopScreencast").catch(() => {});
      const fin = Date.now() / 1000;
      fs.writeFileSync(path.join(dir, "cuadros.json"), JSON.stringify({ cuadros, fin }));
      return { cuadros, fin };
    },
  };
}

function ffmpeg(args) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
  return r.status === 0;
}

/** Arma el .mp4 a 30 fps constantes respetando la hora real de cada cuadro. modo: "escritorio" | "celular". */
export function armar(nombre, { modo = "escritorio", desde = 0, hasta = Infinity } = {}) {
  const dir = path.join(RAW, ".cuadros", nombre);
  const { cuadros, fin } = JSON.parse(fs.readFileSync(path.join(dir, "cuadros.json"), "utf8"));
  const t0 = cuadros[0].t;
  const sel = cuadros.filter((c) => c.t - t0 >= desde - 0.5 && c.t - t0 <= hasta);
  let lista = "ffconcat version 1.0\n";
  sel.forEach((c, i) => {
    const sig = i + 1 < sel.length ? sel[i + 1].t : Math.min(fin, t0 + hasta);
    lista += `file '${c.file}'\nduration ${Math.max(0.001, sig - c.t).toFixed(4)}\n`;
  });
  lista += `file '${sel.at(-1).file}'\n`;
  const listaF = path.join(dir, "lista.ffconcat");
  fs.writeFileSync(listaF, lista);
  const out = path.join(RAW, `${nombre}.mp4`), tmp = path.join(RAW, `${nombre}.tmp.mp4`);
  const enc = ["-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-color_range", "tv", "-r", "30", "-movflags", "+faststart", tmp];
  let ok;
  if (modo === "celular") {
    const m = marcoCelular();
    ok = ffmpeg(["-f", "concat", "-safe", "0", "-i", listaF, "-loop", "1", "-i", m.fondo, "-loop", "1", "-i", m.mascara,
      "-filter_complex",
      `[0:v]fps=30,scale=${m.w}:${m.h}:flags=lanczos:out_range=tv,format=yuv420p,setsar=1[p];[1:v][p]overlay=${m.x}:${m.y}:shortest=1[a];[a][2:v]overlay=0:0:shortest=1,format=yuv420p[v]`,
      "-map", "[v]", ...enc]);
  } else {
    ok = ffmpeg(["-f", "concat", "-safe", "0", "-i", listaF, "-vf", "fps=30,scale=1920:1080:flags=lanczos:out_range=tv,setsar=1,format=yuv420p", ...enc]);
  }
  if (!ok) throw new Error(`ffmpeg falló armando ${nombre}`);
  fs.renameSync(tmp, out);
  return out;
}

// Marco de celular: pantalla 429×928 (390×844 a 1.1) centrada sobre #0E0E12.
export const PANTALLA = { w: 430, h: 930, borde: 16, radio: 58 };
export function marcoCelular() {
  const { w, h, borde } = PANTALLA;
  const x = Math.round((1920 - w) / 2), y = Math.round((1080 - h) / 2);
  return { w, h, x, y, borde, fondo: path.join(RAW, ".marco/fondo.png"), mascara: path.join(RAW, ".marco/mascara.png") };
}
/** Dibuja el fondo (con sombra) y la máscara del bisel como PNG, con el propio navegador. */
export async function prepararMarco(browser) {
  const m = marcoCelular(), { radio } = PANTALLA;
  fs.mkdirSync(path.dirname(m.fondo), { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const cuerpo = `position:absolute;left:${m.x - m.borde}px;top:${m.y - m.borde}px;width:${m.w + 2 * m.borde}px;height:${m.h + 2 * m.borde}px;border-radius:${radio + m.borde}px;box-sizing:border-box`;
  await page.setContent(`<body style="margin:0;background:#0E0E12"><div style="${cuerpo};background:#121217;box-shadow:0 30px 90px rgba(0,0,0,.75),0 0 0 2px #3a3a46,0 0 140px rgba(255,90,60,.10)"></div></body>`);
  await page.screenshot({ path: m.fondo });
  // Máscara = el mismo fondo con bisel, con el hueco de la pantalla (esquinas redondeadas) transparente.
  const fondo = fs.readFileSync(m.fondo).toString("base64");
  await page.setContent(`<body style="margin:0;background:transparent"><canvas id="c" width="1920" height="1080"></canvas></body>`);
  const png = await page.evaluate(async ([fondo, m, radio]) => {
    const img = new Image(); img.src = "data:image/png;base64," + fondo; await img.decode();
    const c = document.getElementById("c"), x = c.getContext("2d");
    x.drawImage(img, 0, 0);
    x.fillStyle = "#1c1c24"; x.beginPath(); x.arc(960, m.y - m.borde / 2, 4, 0, 7); x.fill();
    x.globalCompositeOperation = "destination-out";
    x.beginPath(); x.roundRect(m.x, m.y, m.w, m.h, radio); x.fill();
    return c.toDataURL("image/png").split(",")[1];
  }, [fondo, m, radio]);
  fs.writeFileSync(m.mascara, Buffer.from(png, "base64"));
  await page.close();
}

// Bounding boxes de elementos en px del video de escritorio (1920×1080).
export async function cajaVideo(loc) {
  const b = await loc.boundingBox().catch(() => null);
  if (!b) return null;
  const k = ESCRITORIO.deviceScaleFactor;
  const x = Math.max(0, b.x * k), y = Math.max(0, b.y * k);
  return { x: Math.round(x), y: Math.round(y), w: Math.round(Math.min(1920 - x, b.width * k)), h: Math.round(Math.min(1080 - y, b.height * k)) };
}

/** Oculta el indicador de desarrollo de Next.js (no es parte de la app). */
export async function sinIndicadorDev(ctx) {
  await ctx.addInitScript(() => {
    setInterval(() => document.querySelectorAll("nextjs-portal").forEach((n) => { n.style.display = "none"; }), 200);
    addEventListener("focusin", (e) => { if (e.target instanceof HTMLElement) e.target.spellcheck = false; }, true); // sin subrayado rojo del corrector
  });
}
/** Con la foto provisional el recorte de fondo deja ruido: se bloquea el modelo y la app usa la foto completa (su plan B). */
export const RECORTE = process.env.RECORTE ?? (FOTO.includes("provisional") ? "0" : "1");
export async function quizaSinRecorte(ctx) {
  if (RECORTE === "0") await ctx.route("https://staticimgly.com/**", (r) => r.abort());
}
export async function contexto(browser, tipo, extra = {}) {
  const ctx = await browser.newContext({ ...(tipo === "celular" ? CELULAR : ESCRITORIO), ...extra });
  await sinIndicadorDev(ctx);
  await quizaSinRecorte(ctx);
  if (tipo === "celular") await conToque(ctx); else await conCursor(ctx);
  return ctx;
}

/** Desliza con el dedo: el dedo se mueve (dx, dy) y el contenedor (selector o la página) se desplaza en suave.
 *  shortcut: el gesto táctil real (Input.synthesizeScrollGesture) no desplaza en headless; se usa scrollBy. */
export async function deslizar(page, x, y, dx, dy, ms = 450, selector = null) {
  await page.evaluate(([x, y]) => window.__dedo(x, y), [x, y]);
  await esperar(250);
  await page.evaluate(([x, y, dx, dy, ms, sel]) => {
    document.querySelectorAll(".__dedo").forEach((d) => {
      d.style.transition = `left ${ms}ms ease-in-out, top ${ms}ms ease-in-out, opacity .3s`; d.style.left = x + dx + "px"; d.style.top = y + dy + "px"; });
    (sel ? document.querySelector(sel) : window).scrollBy({ left: -dx, top: -dy, behavior: "smooth" });
  }, [x, y, dx, dy, ms, selector]);
  await esperar(ms);
  await page.evaluate(() => window.__dedoFuera());
}
