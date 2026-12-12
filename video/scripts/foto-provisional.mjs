// Foto provisional: public/ejemplo/jugo.svg sobre fondo cálido, JPEG 1200 px → video/assets/jugo-provisional.jpg
import fs from "node:fs";
import path from "node:path";
import { navegador, VIDEO } from "./lib.mjs";
const svg = fs.readFileSync(path.join(VIDEO, "../public/ejemplo/jugo.svg"), "utf8");
const b = await navegador();
const p = await b.newPage({ viewport: { width: 1200, height: 1200 } });
await p.setContent(`<body style="margin:0;width:1200px;height:1200px;display:grid;place-items:center;background:#fffaf2">
<div style="width:1050px;height:1050px;filter:drop-shadow(0 30px 40px rgba(90,40,10,.35))">${svg.replace("<svg", '<svg width="1050" height="1050"')}</div></body>`);
await p.screenshot({ path: path.join(VIDEO, "assets/jugo-provisional.jpg"), type: "jpeg", quality: 92 });
await b.close();
