// Café Misti (ejemplo para el modo Empresa): logo SVG propio → PNG, y foto provisional de un café.
import fs from "node:fs";
import path from "node:path";
import { navegador, VIDEO } from "./lib.mjs";
const A = path.join(VIDEO, "assets");
const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <circle cx="200" cy="200" r="190" fill="#f3e5c8" stroke="#5a3a22" stroke-width="14"/>
  <path d="M70 230 L160 110 L200 160 L235 120 L330 230 Z" fill="#5a3a22"/>
  <path d="M160 110 L185 143 L172 150 L160 135 L147 150 L137 142 Z M235 120 L255 147 L243 152 L235 140 L226 150 Z" fill="#fff"/>
  <rect x="120" y="238" width="160" height="22" rx="6" fill="#5a3a22"/>
  <text x="200" y="312" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="58" fill="#5a3a22">Café Misti</text>
  <text x="200" y="348" text-anchor="middle" font-family="Georgia, serif" font-size="22" letter-spacing="6" fill="#8a5a36">AREQUIPA</text>
</svg>`;
fs.writeFileSync(path.join(A, "cafe-misti-logo.svg"), logo);
const taza = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="900" height="900">
  <ellipse cx="300" cy="470" rx="230" ry="44" fill="#e9dcc4"/><ellipse cx="300" cy="462" rx="200" ry="34" fill="#fff"/>
  <path d="M150 250 h300 l-30 190 q-5 30 -35 30 h-170 q-30 0 -35 -30 z" fill="#fff" stroke="#e2d3b8" stroke-width="6"/>
  <path d="M446 290 q70 0 60 60 q-10 55 -80 50" fill="none" stroke="#fff" stroke-width="26"/>
  <ellipse cx="300" cy="252" rx="150" ry="26" fill="#6b3f22"/><ellipse cx="300" cy="250" rx="110" ry="16" fill="#a8703f"/>
  <path d="M260 210 q-20 -40 10 -70 q25 -30 0 -60 M320 210 q-20 -40 10 -70 q25 -30 0 -60" fill="none" stroke="#c9b9a0" stroke-width="10" stroke-linecap="round" opacity=".7"/>
</svg>`;
const b = await navegador();
const p = await b.newPage({ viewport: { width: 400, height: 400 } });
await p.setContent(`<body style="margin:0;background:transparent">${logo}</body>`);
await p.screenshot({ path: path.join(A, "cafe-misti-logo.png"), omitBackground: true });
await p.setViewportSize({ width: 1200, height: 1200 });
await p.setContent(`<body style="margin:0;width:1200px;height:1200px;display:grid;place-items:center;background:#f6efe3">${taza}</body>`);
await p.screenshot({ path: path.join(A, "cafe-provisional.jpg"), type: "jpeg", quality: 92 });
await b.close();
