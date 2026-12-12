// Servidor local para grabar E6: una "ventana de Deska" (host.html) y cada panel en su propio origen con el SDK falso.
//   node server.mjs [idPelea]   → host en http://127.0.0.1:4310/ (pulso :4311, pulso-consejo :4312)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = fileURLToPath(new URL(".", import.meta.url));
const PANELES = resolve(AQUI, "../../../deska-panels");
const PUERTO = Number(process.env.PUERTO || 4310);
const pelea = process.argv[2];
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const semillas = {
  pulso: pelea ? { servidor: "http://localhost:3000", plan: "negocio",
    recientes: [{ id: pelea, negocio: "Jugos Doña Rosmeri", producto: "Jugo de papaya con naranja", fecha: new Date().toISOString(), estado: "lista" }] } : {},
  "pulso-consejo": {},
};

function servir(dir, semilla) {
  return async (req, res) => {
    const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let file;
    if (p === "/__deska/sdk.js") file = join(AQUI, "mock-sdk.js");
    else if (p === "/__mock/themes.json") file = join(AQUI, "themes.json");
    else if (p === "/__mock/semilla.json") { res.writeHead(200, { "Content-Type": T[".json"] }); return res.end(JSON.stringify(semilla)); }
    else file = join(dir, normalize(p === "/" ? "/index.html" : p));
    if (!file.startsWith(dir) && !file.startsWith(AQUI)) { res.writeHead(404); return res.end(); }
    try { const body = await readFile(file); res.writeHead(200, { "Content-Type": T[extname(file)] || "text/plain", "Cache-Control": "no-store" }); res.end(body); }
    catch { res.writeHead(404); res.end("no"); }
  };
}
createServer(servir(AQUI, {})).listen(PUERTO, "127.0.0.1");
createServer(servir(join(PANELES, "pulso"), semillas.pulso)).listen(PUERTO + 1, "127.0.0.1");
createServer(servir(join(PANELES, "pulso-consejo"), semillas["pulso-consejo"])).listen(PUERTO + 2, "127.0.0.1");
console.log(`listo http://127.0.0.1:${PUERTO}/host.html`);
