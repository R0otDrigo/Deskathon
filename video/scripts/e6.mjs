// E6 (escritorio): los paneles de Deska en una ventana tipo app. Pulso un momento (Cuarto de Guerra embebido)
// y Pulso Consejo: "Cargar ejemplo" + 3 agentes (frontend, backend, usuario-nuevo) evaluando en paralelo por agent.action.
// Uso: node e6.mjs   (levanta y apaga su propio servidor en 4310–4312)
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { navegador, contexto, grabar, armar, clic, ir, mover, esperar, azar, manual, RAW, AQUI } from "./lib.mjs";

const id = JSON.parse(fs.readFileSync(path.join(RAW, "pelea.json"), "utf8")).id;
const srv = spawn(process.execPath, [path.join(AQUI, "deska/server.mjs"), id], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => srv.stdout.once("data", r));
const marcas = {};
try {
  const browser = await navegador();
  // Más zoom que el resto (1440×810 a 1.333 = 1920×1080): los paneles tienen letra chica.
  const page = await (await contexto(browser, "escritorio", { viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1920 / 1440 })).newPage();
  manual.add(page);
  await page.goto("http://127.0.0.1:4310/host.html", { waitUntil: "networkidle" });
  await esperar(1200);
  const pulso = page.frameLocator("#f-pulso");
  const g = await grabar(page, "E6");
  await mover(page, 580, 380, 600); await esperar(1500);

  // Pulso: abre la pelea reciente de Doña Rosmeri en el Cuarto de Guerra embebido.
  marcas.pulso_s = +g.ahora().toFixed(2);
  await clic(page, pulso.getByRole("button", { name: "Abrir Jugos Doña Rosmeri" }));
  await esperar(2500);
  await mover(page, 860, 320); await esperar(2500);
  await mover(page, 950, 500); await esperar(3500);

  // Pulso Consejo.
  marcas.consejo_s = +g.ahora().toFixed(2);
  await clic(page, page.locator("#t-consejo"));
  await esperar(1500);
  const consejo = page.frameLocator("#f-consejo");
  await clic(page, consejo.locator("#b-ejemplo"));
  marcas.ejemplo_s = +g.ahora().toFixed(2);
  await esperar(2500);
  const marco = page.frames().find((f) => f.url().includes(":4312"));

  // Tres agentes en paralelo, cada uno por su rol, solo con agent.action.
  marcas.agentes_s = +g.ahora().toFixed(2);
  const agentes = marco.evaluate(async () => {
    const m = window.__mock;
    const gusto = { frontend: { A: 4, B: 4, C: 3 }, backend: { A: 4, B: 4, C: 2 }, "usuario-nuevo": { A: 3, B: 5, C: 4 } };
    const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
    async function agente(rol, i) {
      await pausa(i * 350);
      for (;;) {
        const ev = await m.call("leer_siguiente_evaluacion", { rol });
        if (!ev.hayEvaluacion) return;
        await pausa(1800 + Math.random() * 1000); // "piensa"
        const nota = (op) => Object.fromEntries(ev.criterios.map((c, k) => [c.id, Math.max(1, Math.min(5, gusto[rol][op] - (k % 3 === 2 ? 1 : 0)))]));
        const pa = gusto[rol][ev.a.id], pb = gusto[rol][ev.b.id];
        await m.call("evaluar", { evaluacionId: ev.evaluacionId, rol, puntajes: { a: nota(ev.a.id), b: nota(ev.b.id) },
          ganador: pa >= pb ? "a" : "b", razon: `Mejor en ${ev.criterios[0].nombre.toLowerCase()} y ${ev.criterios[1].nombre.toLowerCase()}.` });
      }
    }
    await Promise.all(["frontend", "backend", "usuario-nuevo"].map(agente));
    return m.errores;
  });
  // Mientras tanto el cursor mira el ranking, la matriz y el feed.
  const zonas = ["#ranking", "#matriz", "#feed", "#matriz"];
  let k = 0, fin = false;
  agentes.then(() => { fin = true; });
  while (!fin) { await ir(page, consejo.locator(zonas[k++ % zonas.length])).catch(() => {}); await esperar(azar(1200, 2000)); }
  const errores = await agentes;
  marcas.agentes_fin_s = +g.ahora().toFixed(2);

  // Los otros 2 roles del ejemplo (UX y producto) se completan con "Simular evaluaciones".
  await esperar(800);
  await clic(page, consejo.locator("#b-simular"));
  await marco.waitForFunction(() => { const t = document.getElementById("progreso").textContent.match(/(\d+) de (\d+)/); return t && t[1] === t[2]; }, null, { timeout: 60_000 });
  await ir(page, consejo.locator("#matriz")); await esperar(2000);

  // Un agente lee el desacuerdo y propone el acuerdo.
  marcas.acuerdo_s = +g.ahora().toFixed(2);
  const acuerdo = await marco.evaluate(async () => {
    const m = window.__mock;
    const d = await m.call("leer_desacuerdo");
    const r = await m.call("leer_resultado");
    const elegida = r.ranking[0].id;
    const ceden = d.posiciones.filter((p) => p.prefiere !== elegida).map((p) => p.rol);
    return m.call("proponer_acuerdo", { opcionElegida: elegida, rolesQueCeden: ceden,
      condiciones: ["Mostrar el total con envío desde el primer paso", "Guardar los datos si la persona vuelve", "Probar con lector de pantalla antes de lanzar"],
      justificacion: "Es la que mejor puntaje tuvo en el consejo; los roles que preferían otra ceden a cambio de estas condiciones." });
  });
  await esperar(800);
  const c = await consejo.locator("#cierre").boundingBox();
  await mover(page, c.x + c.width * 0.85, c.y + c.height * 0.2); await esperar(4000);
  await g.parar();
  fs.writeFileSync(path.join(RAW, "E6.marcas.json"), JSON.stringify({ ...marcas, acuerdo, errores_sdk: errores }, null, 2));
  console.log("E6:", armar("E6"), marcas, acuerdo, errores);
  await browser.close();
} finally {
  srv.kill();
}
