// Panel de Deska para Pulso: lanza una pelea de ejemplo y dibuja un Cuarto de Guerra simple a partir del stream.
"use strict";

const $ = (id) => document.getElementById(id);
// Fuera de Deska (vista previa en el navegador) usamos un reemplazo mínimo del SDK.
if (!window.deska) {
  const mem = {};
  window.deska = {
    ready: async () => ({}),
    storage: { get: async (k) => mem[k] ?? null, set: async (k, v) => { mem[k] = v; } },
    openUrl: async (u) => { window.open(u, "_blank", "noopener"); },
  };
}
const FASES = [
  ["Investigar", ["creada", "investigando"]], ["Jurado", ["casting"]], ["Crear", ["creando"]],
  ["Pelear", ["ronda1", "refinando", "final"]], ["Diseñar", ["diseñando"]], ["Revisar", ["revisando"]],
];
const COLOR = { orquestador: "#e5243f", investigadora: "#14a3a3", casting: "#8b5cf6", creativo: "#f08c1a", jurado: "#3b82f6", refinador: "#d4a20f", disenador: "#ec4899", revisor: "#ef4444", reportero: "#64748b", enjambre: "#eab308" };
const NOMBRE = { orquestador: "Don Pulso", investigadora: "Invés", casting: "Cata", creativo: "Creativos", jurado: "Jurado", refinador: "Refi", disenador: "Dani", revisor: "Revi", reportero: "Repo", enjambre: "Enjambre" };
const DEFAULT_URL = "https://pulso.vercel.app";

let base = DEFAULT_URL;
let estado = null;
let lector = null;

function nuevoEstado(id) {
  return { id, ultimo: 0, etapa: "creada", fallida: false, campanas: {}, jurados: {}, votos: [], duelo: null, linea: [], ganadora: null, error: "" };
}

function reducir(s, e) {
  if (e.id <= s.ultimo) return;
  s.ultimo = e.id;
  const d = e.datos || {};
  switch (e.tipo) {
    case "fase": if (d.estado === "fallida") s.fallida = true; else { s.etapa = d.estado; s.fallida = false; } break;
    case "jurado.creado": s.jurados[d.jurado.id] = d.jurado; break;
    case "campana.creada": case "campana.refinada": s.campanas[d.campana.id] = Object.assign({}, s.campanas[d.campana.id], d.campana, s.campanas[d.campana.id] ? { elo: s.campanas[d.campana.id].elo } : {}); break;
    case "elo.actualizado": for (const [k, v] of Object.entries(d.elos || {})) if (s.campanas[k]) s.campanas[k].elo = v; break;
    case "campana.eliminada": if (s.campanas[d.campana]) s.campanas[d.campana].estado = "eliminada"; break;
    case "duelo": s.duelo = d; break;
    case "voto": s.votos.push(d.voto); break;
    case "entrega.lista": s.ganadora = d.ganadora; s.etapa = "lista"; break;
    case "error": s.error = e.mensaje; break;
  }
  if (!["elo.actualizado", "duelo", "voto"].includes(e.tipo)) {
    s.linea.unshift({ agente: e.agente, mensaje: e.mensaje.replace(/^(el|la) Orquestador(a)?:\s*|^[A-ZÁÉÍÓÚ][\wáéíóúñ]+, (el|la|los) [^:]{1,32}:\s*/u, "") });
    s.linea.length = Math.min(s.linea.length, 8);
  }
}

const letras = (s) => Object.keys(s.campanas).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
function letra(s, id) { return "ABCDEFGHIJ"[letras(s).indexOf(id)] || "?"; }

function el(tag, attrs, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (k === "class") n.className = v; else if (k === "style") n.style.cssText = v; else n.setAttribute(k, v);
  for (const h of hijos) n.append(h);
  return n;
}

function pintar() {
  const s = estado;
  if (!s) return;
  const i = s.etapa === "lista" ? FASES.length : Math.max(0, FASES.findIndex(([, est]) => est.includes(s.etapa)));
  $("fases").replaceChildren(...FASES.map(([n], k) => el("li", { class: k < i ? "hecha" : k === i && !s.fallida ? "ahora" : "" }, n)));
  $("avance").style.width = `${Math.max(3, (i / FASES.length) * 100)}%`;

  const orden = Object.values(s.campanas).sort((a, b) => (a.estado === "eliminada") - (b.estado === "eliminada") || b.elo - a.elo);
  const lider = orden.find((c) => c.estado !== "eliminada");
  $("tablero").replaceChildren(...(orden.length ? orden.map((c) => el("li", { class: c.estado === "eliminada" ? "fuera" : c === lider && c.elo > 1000 ? "lider" : "" },
    el("span", { class: "l" }, letra(s, c.id)), el("span", { class: "t" }, c.titular), el("span", { class: "p" }, String(Math.round(c.elo))),
  )) : [el("li", {}, el("span", { class: "t soft" }, "Los Creativos están por presentar sus campañas…"))]));

  const d = s.duelo, enRonda = d && ((s.etapa === "ronda1" && d.ronda === 1) || (s.etapa === "final" && d.ronda === 3));
  $("duelo").hidden = !enRonda;
  if (enRonda && s.campanas[d.a] && s.campanas[d.b]) {
    const v = [...s.votos].reverse().find((x) => x.jurado === d.jurado && [x.a, x.b].includes(d.a) && [x.a, x.b].includes(d.b));
    const j = s.jurados[d.jurado];
    $("duelo").replaceChildren(
      el("div", { class: "vs" },
        el("span", { class: v && v.ganadora === d.a ? "gano" : "" }, `${letra(s, d.a)}: ${s.campanas[d.a].titular}`), el("em", {}, "vs"),
        el("span", { class: v && v.ganadora === d.b ? "gano" : "" }, `${letra(s, d.b)}: ${s.campanas[d.b].titular}`)),
      el("p", {}, j ? `${j.nombre}, ${j.edad}: ` : "", v ? `“${v.razon}”` : "pensando…"),
      v ? el("p", { class: "soft" }, `Prueba: ${v.evidencia}`) : "",
    );
  }

  $("linea").replaceChildren(...s.linea.map((x) => el("li", { style: `--c:${COLOR[x.agente] || "#e5243f"}` }, el("b", {}, NOMBRE[x.agente] || "Pulso"), " ", x.mensaje)));
  $("fin").hidden = !s.ganadora && !s.fallida;
  if (s.ganadora) {
    $("ganadora").textContent = `Ganó la campaña ${letra(s, s.ganadora)}: “${s.campanas[s.ganadora] ? s.campanas[s.ganadora].titular : ""}”`;
    $("ver").textContent = "Ver la campaña";
  } else if (s.fallida) {
    $("ganadora").textContent = `La pelea se detuvo. ${s.error}`;
    $("ver").textContent = "Intentar de nuevo";
  }
}

// SSE leído con fetch (el sandbox no garantiza EventSource). Reconecta desde el último evento si se corta.
async function escuchar(id) {
  if (lector) lector.cancel().catch(() => {});
  estado = nuevoEstado(id);
  $("guerra").hidden = false;
  pintar();
  for (let intento = 0; intento < 30 && estado.id === id && !estado.ganadora && !estado.fallida; intento++) {
    try {
      const r = await fetch(`${base}/api/peleas/${id}/stream?desde=${estado.ultimo}`);
      if (r.status === 404) { avisar("No encontramos esa pelea."); return; }
      lector = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await lector.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let k;
        while ((k = buf.indexOf("\n\n")) >= 0) {
          const bloque = buf.slice(0, k); buf = buf.slice(k + 2);
          const data = bloque.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
          if (!data || estado.id !== id) continue;
          try { reducir(estado, JSON.parse(data)); } catch { /* mensaje que no es un evento */ }
        }
        pintar();
      }
    } catch {
      avisar("Se cortó la conexión. Volviendo a conectar…");
    }
    await new Promise((ok) => setTimeout(ok, 1500));
  }
}

function avisar(t) { $("aviso").textContent = t; $("aviso").hidden = !t; }

async function fotoEjemplo() {
  const img = new Image();
  img.src = "jugo.svg";
  await img.decode();
  const c = document.createElement("canvas");
  c.width = 600; c.height = 800;
  c.getContext("2d").drawImage(img, 0, 0, 600, 800);
  return c.toDataURL("image/png");
}

async function lanzar() {
  avisar("");
  $("lanzar").disabled = true; $("lanzar").textContent = "Preparando la pelea…";
  try {
    const body = {
      plan: "negocio", foto: await fotoEjemplo(), fotoRecortada: true,
      negocio: { nombre: "Juguería Doña Rosa", rubro: "Jugos", producto: "Jugo de papaya con naranja", precio: "S/ 6", distrito: "Comas", objetivo: "mas_clientes", nota: "Quiero más clientes en la mañana." },
    };
    const r = await fetch(`${base}/api/peleas`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.id) throw new Error(j.error || "No pudimos empezar la pelea.");
    await deska.storage.set("ultima", j.id).catch(() => {});
    escuchar(j.id);
  } catch (e) {
    avisar(`${e.message === "Failed to fetch" ? "No pudimos conectarnos con Pulso. Revisa la dirección del servidor." : e.message}`);
  } finally {
    $("lanzar").disabled = false; $("lanzar").textContent = "Lanzar pelea de ejemplo";
  }
}

async function iniciar() {
  try { await deska.ready(); } catch { /* fuera de Deska (vista previa) seguimos igual */ }
  base = (await deska.storage.get("url").catch(() => null)) || DEFAULT_URL;
  $("url").value = base;
  $("lanzar").addEventListener("click", lanzar);
  $("abrir").addEventListener("submit", (e) => { e.preventDefault(); const id = $("pid").value.trim().split("/").pop(); if (id) escuchar(id); });
  $("ajustes").addEventListener("click", () => { const f = $("config"); f.hidden = !f.hidden; $("ajustes").setAttribute("aria-expanded", String(!f.hidden)); });
  $("config").addEventListener("submit", async (e) => {
    e.preventDefault();
    base = $("url").value.trim().replace(/\/+$/, "");
    await deska.storage.set("url", base).catch(() => {});
    $("config").hidden = true;
  });
  $("ver").addEventListener("click", async () => {
    if (!estado) return;
    if (estado.fallida) {
      const r = await fetch(`${base}/api/peleas/${estado.id}/reintentar`, { method: "POST" }).catch(() => null);
      if (r && r.ok) escuchar(estado.id); else avisar("No pudimos relanzarla. Prueba otra vez.");
      return;
    }
    Promise.resolve(deska.openUrl(`${base}/resultado/${estado.id}`)).catch(() => avisar("No pudimos abrir el link."));
  });
  const ultima = await deska.storage.get("ultima").catch(() => null);
  if (ultima) escuchar(ultima);
}

iniciar();
