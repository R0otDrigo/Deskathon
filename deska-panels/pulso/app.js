// Panel de Deska para Pulso: pide una simulación, muestra el Cuarto de Guerra embebido
// (o una vista simple hecha con los eventos si el embed no se puede) y guarda las recientes.
"use strict";

// Host del despliegue. Si cambia, cámbialo aquí y en panel.json (network y embeds).
const HOST = "pulso-deskathon.vercel.app";

const $ = (id) => document.getElementById(id);
const FASES = [
  ["Investigar", ["creada", "investigando"]], ["Jurado", ["casting"]], ["Crear", ["creando"]],
  ["Pelear", ["ronda1", "refinando", "final"]], ["Diseñar", ["diseñando"]], ["Revisar", ["revisando"]],
];
const NOMBRE = { orquestador: "Don Pulso", investigadora: "Invés", casting: "Cata", creativo: "Creativos", jurado: "Jurado", refinador: "Refi", disenador: "Dani", revisor: "Revi", reportero: "Repo", enjambre: "Enjambre" };
const ESTADO_TXT = { lista: "Lista", fallida: "Se detuvo" };
const EJEMPLO = { nombre: "Juguería Doña Rosa", rubro: "Jugos", producto: "Jugo de papaya con naranja", precio: "S/ 6", distrito: "Comas", objetivo: "mas_clientes" };
const CAMPOS = [["nombre", "nombre del negocio"], ["rubro", "rubro"], ["producto", "producto"], ["precio", "precio"], ["distrito", "distrito"]];

let base = `https://${HOST}`;
let plan = "negocio";
let foto = "";          // data URL lista para enviar
let recientes = [];     // [{ id, negocio, producto, fecha, estado }]
let sim = null;         // simulación abierta: estado armado con sus eventos
let vista = "embed";    // "embed" o "simple"
let embed = null;       // lo que devuelve deska.embed.attach
let reloj = null;
let reintento = null;   // qué hacer al tocar "Intentar otra vez"

// ---------- utilidades ----------

function el(tag, attrs, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (k === "class") n.className = v; else n.setAttribute(k, v);
  n.append(...hijos);
  return n;
}

const errorHumano = (e) => (e instanceof TypeError || !e.message ? "No pudimos conectarnos con Pulso. Revisa tu internet y prueba otra vez." : e.message);

/** Redimensiona a máx `lado` px, como la app: JPEG 0.85 sobre blanco (o PNG si se pide). */
async function aDataURL(src, { lado = 900, png = false } = {}) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const ctx = c.getContext("2d");
  if (!png) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return png ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85);
}

function ponerFoto(dato) {
  foto = dato;
  $("foto-vista").src = dato;
  $("foto-vista").hidden = !dato;
  $("foto-texto").textContent = dato ? "Cambiar foto" : "Toca para subir una foto";
}

// ---------- pantallas del escenario ----------

function mostrar(cual) {
  for (const id of ["vacio", "cargando", "error", "slot", "simple"]) $(id).hidden = id !== cual;
}

function cargando(texto) { $("cargando-texto").textContent = texto; mostrar("cargando"); }

function fallo(titulo, texto, accion) {
  quitarEmbed();
  $("error-titulo").textContent = titulo;
  $("error-texto").textContent = texto;
  reintento = accion;
  mostrar("error");
}

// ---------- recientes ----------

async function guardarRecientes() {
  await deska.storage.set("recientes", recientes).catch(() => {});
  pintarRecientes();
}

function pintarRecientes() {
  $("recientes-vacio").hidden = recientes.length > 0;
  $("recientes").replaceChildren(...recientes.map((r) => {
    const abrir = el("button", { type: "button", "aria-label": `Abrir ${r.negocio}` }, "Abrir");
    abrir.addEventListener("click", () => abrirSim(r.id));
    const bajar = el("button", { type: "button", "aria-label": `Descargar la entrega de ${r.negocio}` }, "Descargar");
    bajar.disabled = r.estado !== "lista";
    bajar.addEventListener("click", () => descargar(r, bajar));
    const fecha = new Date(r.fecha).toLocaleString("es-PE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    return el("li", { class: sim && sim.id === r.id ? "activa" : "" },
      el("span", { class: "nombre" }, `${r.negocio} · ${r.producto}`),
      el("span", { class: "meta" }, `${fecha} `, el("span", { class: `chip ${r.estado}` }, ESTADO_TXT[r.estado] || "En curso")),
      el("span", { class: "botones" }, abrir, bajar));
  }));
}

async function marcarEstado(id, estado) {
  const r = recientes.find((x) => x.id === id);
  if (!r || r.estado === estado) return;
  r.estado = estado;
  await guardarRecientes();
}

// Sin descargas en el sandbox: deska.files.save abre el diálogo de guardar. Fuera de Deska, un <a download>.
async function descargar(r, boton) {
  const aviso = $("descarga-aviso");
  aviso.hidden = true;
  const antes = boton.textContent;
  boton.disabled = true; boton.textContent = "Bajando…";
  try {
    const res = await fetch(`${base}/api/peleas/${r.id}/zip`);
    if (!res.ok) throw new Error(res.status === 404 ? "No encontramos esa simulación en Pulso." : "La entrega todavía no está lista. Prueba en un rato.");
    const blob = await res.blob();
    const nombre = `pulso-${r.negocio.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || r.id}.zip`;
    if (deska.files && deska.files.save) await deska.files.save(blob, nombre);
    else {
      const a = el("a", { href: URL.createObjectURL(blob), download: nombre });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
  } catch (e) {
    if (e.code === "declined") return; // la persona canceló el diálogo
    aviso.textContent = e.code === "not_focused" ? "Toca el panel y vuelve a intentar la descarga." : errorHumano(e);
    aviso.hidden = false;
  } finally {
    boton.disabled = false; boton.textContent = antes;
  }
}

// ---------- pedir una simulación ----------

function leerPedido() {
  const faltan = CAMPOS.filter(([id]) => !$(id).value.trim());
  if (!foto) faltan.unshift(["foto", "foto"]);
  if (faltan.length) {
    $("falta").textContent = `Falta: ${faltan.map(([, n]) => n).join(", ")}.`;
    $("falta").hidden = false;
    $(faltan[0][0]).focus();
    return null;
  }
  $("falta").hidden = true;
  const v = (id) => $(id).value.trim();
  // Mismo cuerpo que components/pedido/Pedido.tsx (sin marca ni segmentos).
  return {
    plan, foto, fotoRecortada: false,
    negocio: { nombre: v("nombre"), rubro: v("rubro"), producto: v("producto"), precio: v("precio"), distrito: v("distrito"), objetivo: $("objetivo").value },
  };
}

async function simular(body) {
  cerrarSim();
  $("titulo").textContent = body.negocio.nombre;
  $("simular").disabled = true;
  cargando("Mandando tu producto a Pulso…");
  try {
    const r = await fetch(`${base}/api/peleas`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.id) throw new Error(j.error || "Pulso no pudo empezar la simulación. Prueba otra vez.");
    recientes = [{ id: j.id, negocio: body.negocio.nombre, producto: body.negocio.producto, fecha: new Date().toISOString(), estado: "creada" }, ...recientes].slice(0, 12);
    await guardarRecientes();
    abrirSim(j.id);
  } catch (e) {
    fallo("No pudimos empezar la simulación", errorHumano(e), () => simular(body));
  } finally {
    $("simular").disabled = false;
  }
}

// ---------- ver una simulación ----------

function nuevoEstado(id) {
  return { id, ultimo: 0, estado: "creada", campanas: {}, linea: [], ganadora: null, fallos: 0 };
}

function reducir(s, e) {
  if (e.id <= s.ultimo) return;
  s.ultimo = e.id;
  const d = e.datos || {};
  if (e.tipo === "campana.creada" || e.tipo === "campana.refinada") {
    const prev = s.campanas[d.campana.id];
    s.campanas[d.campana.id] = Object.assign({}, prev, d.campana, prev ? { elo: prev.elo } : {});
  }
  if (e.tipo === "elo.actualizado") for (const [k, v] of Object.entries(d.elos || {})) if (s.campanas[k]) s.campanas[k].elo = v;
  if (e.tipo === "campana.eliminada" && s.campanas[d.campana]) s.campanas[d.campana].estado = "eliminada";
  if (e.tipo === "entrega.lista") s.ganadora = d.ganadora;
  if (!["elo.actualizado", "duelo", "voto", "enjambre.progreso"].includes(e.tipo)) {
    s.linea.unshift({ agente: e.agente, mensaje: e.mensaje.replace(/^[^:]{1,40}:\s*/u, "") });
    s.linea.length = Math.min(s.linea.length, 30);
  }
}

const letras = (s) => Object.keys(s.campanas).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
const letra = (s, id) => "ABCDEFGHIJ"[letras(s).indexOf(id)] || "?";

function pintarSimple() {
  const s = sim;
  const terminada = s.estado === "lista";
  const i = terminada ? FASES.length : Math.max(0, FASES.findIndex(([, est]) => est.includes(s.estado)));
  $("fases").replaceChildren(...FASES.map(([n], k) => el("li", { class: k < i ? "hecha" : k === i && s.estado !== "fallida" ? "ahora" : "" }, n)));
  $("avance").style.width = `${Math.max(3, (i / FASES.length) * 100)}%`;

  const orden = Object.values(s.campanas).sort((a, b) => (a.estado === "eliminada") - (b.estado === "eliminada") || (b.elo || 0) - (a.elo || 0));
  const lider = s.ganadora ? s.campanas[s.ganadora] : orden.find((c) => c.estado !== "eliminada" && c.elo > 1000);
  $("ranking").replaceChildren(...(orden.length
    ? orden.map((c) => el("li", { class: c.estado === "eliminada" ? "fuera" : c === lider ? "lider" : "" },
      el("span", { class: "l" }, letra(s, c.id)), el("span", { class: "t" }, c.titular || "Campaña"), el("span", { class: "p", title: "puntaje" }, String(Math.round(c.elo || 1000)))))
    : [el("li", {}, el("span"), el("span", { class: "t soft" }, "Los Creativos están por presentar sus campañas…"))]));

  $("linea").replaceChildren(...s.linea.map((x) => el("li", {}, el("b", {}, NOMBRE[x.agente] || "Pulso"), " ", x.mensaje)));

  $("fin").hidden = !terminada && s.estado !== "fallida";
  if (terminada) {
    $("fin-texto").textContent = `Ganó la campaña ${letra(s, s.ganadora)}: “${(s.campanas[s.ganadora] || {}).titular || ""}”`;
    $("fin-boton").textContent = "Descargar la entrega";
  } else if (s.estado === "fallida") {
    $("fin-texto").textContent = "La simulación se detuvo a medio camino.";
    $("fin-boton").textContent = "Intentar otra vez";
  }
}

async function consultar() {
  const s = sim;
  if (!s) return;
  if (deska.visible !== false) {
    try {
      const r = await fetch(`${base}/api/peleas/${s.id}/eventos?desde=${s.ultimo}`);
      if (r.status === 404) {
        await marcarEstado(s.id, "fallida");
        return fallo("No encontramos esta simulación", "Puede que ya no exista en Pulso. Empieza una nueva.", () => nuevaSim());
      }
      if (!r.ok) throw new Error("Pulso no respondió bien.");
      const j = await r.json();
      if (sim !== s) return;
      for (const e of j.eventos) reducir(s, e);
      s.estado = j.estado;
      s.fallos = 0;
      await marcarEstado(s.id, j.estado);
      if (vista === "simple") { pintarSimple(); mostrar("simple"); }
      if (j.estado === "lista" || j.estado === "fallida") return; // terminó: no hace falta seguir preguntando
    } catch {
      if (sim !== s) return;
      // Un corte suelto no asusta a nadie; tres seguidos sí se avisan.
      if (++s.fallos >= 3) return fallo("Se cortó la conexión con Pulso", "Tu simulación sigue corriendo allá. Revisa tu internet y vuelve a conectar.", () => { s.fallos = 0; abrirSim(s.id); });
    }
  }
  reloj = setTimeout(consultar, 2000);
}

function quitarEmbed() {
  if (embed) { try { embed.remove(); } catch { /* ya no estaba */ } }
  embed = null;
}

async function ponerVista(v) {
  vista = v;
  const s = sim;
  $("alternar").textContent = v === "embed" ? "Vista simple" : "Ver Cuarto de Guerra";
  if (v === "simple") {
    quitarEmbed();
    if (s.ultimo) { pintarSimple(); mostrar("simple"); } else cargando("Conectando con el Cuarto de Guerra…");
    return;
  }
  mostrar("slot");
  try {
    embed = await deska.embed.attach($("slot"), `${base}/pelea/${s.id}?embed=1`);
  } catch {
    // Sin embed (Deska viejo, sin permiso o servidor de prueba): vista simple con los eventos.
    if (sim === s) ponerVista("simple");
  }
}

function cerrarSim() {
  clearTimeout(reloj);
  quitarEmbed();
  sim = null;
  pintarRecientes();
}

function abrirSim(id) {
  cerrarSim();
  sim = nuevoEstado(id);
  const r = recientes.find((x) => x.id === id);
  $("titulo").textContent = r ? `${r.negocio} · ${r.producto}` : "Cuarto de Guerra";
  $("alternar").hidden = !deska.embed;
  pintarRecientes();
  ponerVista(vista);
  consultar();
}

function nuevaSim() {
  cerrarSim();
  $("pedido").reset();
  ponerFoto("");
  $("falta").hidden = true;
  $("titulo").textContent = "Cuarto de Guerra";
  $("alternar").hidden = true;
  mostrar("vacio");
  $("nombre").focus();
}

// ---------- arranque ----------

function ponerPlan(p) {
  plan = p;
  for (const b of $("planes").querySelectorAll("button")) b.setAttribute("aria-checked", String(b.dataset.plan === p));
}

async function iniciar() {
  await deska.ready();
  const [servidor, planGuardado, guardadas] = await Promise.all(["servidor", "plan", "recientes"].map((k) => deska.storage.get(k).catch(() => null)));
  if (servidor) base = servidor;
  $("servidor").value = servidor || "";
  if (planGuardado) ponerPlan(planGuardado);
  recientes = Array.isArray(guardadas) ? guardadas : [];
  pintarRecientes();

  $("planes").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-plan]");
    if (!b) return;
    ponerPlan(b.dataset.plan);
    deska.storage.set("plan", plan).catch(() => {});
  });
  $("nueva").addEventListener("click", nuevaSim);
  $("ajustes").addEventListener("click", () => {
    const f = $("config");
    f.hidden = !f.hidden;
    $("ajustes").setAttribute("aria-expanded", String(!f.hidden));
  });
  $("config").addEventListener("submit", async (e) => {
    e.preventDefault();
    const v = $("servidor").value.trim().replace(/\/+$/, "");
    base = v || `https://${HOST}`;
    await (v ? deska.storage.set("servidor", v) : deska.storage.remove("servidor")).catch(() => {});
    $("config").hidden = true;
    $("ajustes").setAttribute("aria-expanded", "false");
  });
  $("servidor-borrar").addEventListener("click", () => { $("servidor").value = ""; $("config").requestSubmit(); });

  $("foto").addEventListener("change", async () => {
    const f = $("foto").files[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    try { ponerFoto(await aDataURL(url)); } catch { ponerFoto(""); $("falta").textContent = "No pudimos leer esa foto. Prueba con otra."; $("falta").hidden = false; }
    URL.revokeObjectURL(url);
  });
  $("ejemplo").addEventListener("click", async () => {
    for (const [k, v] of Object.entries(EJEMPLO)) $(k).value = v;
    $("falta").hidden = true;
    // Un <img src="jugo.svg"> ensucia el canvas (el panel tiene origen opaco); como data: URL no.
    try { ponerFoto(await aDataURL(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(await (await fetch("jugo.svg")).text())}`, { png: true })); } catch { $("falta").textContent = "No pudimos cargar la foto de ejemplo."; $("falta").hidden = false; }
  });
  $("pedido").addEventListener("submit", (e) => {
    e.preventDefault();
    const body = leerPedido();
    if (body) simular(body);
  });

  $("alternar").addEventListener("click", () => sim && ponerVista(vista === "embed" ? "simple" : "embed"));
  $("reintentar").addEventListener("click", () => reintento && reintento());
  $("fin-boton").addEventListener("click", async (e) => {
    const s = sim;
    if (s.estado === "lista") return descargar(recientes.find((x) => x.id === s.id) || { id: s.id, negocio: "pulso" }, e.currentTarget);
    const r = await fetch(`${base}/api/peleas/${s.id}/reintentar`, { method: "POST" }).catch(() => null);
    if (r && r.ok) abrirSim(s.id);
    else fallo("No pudimos relanzarla", "Prueba otra vez en un momento.", () => abrirSim(s.id));
  });

  if (!deska.embed) vista = "simple"; // Deska sin embeds: directo a la vista simple
}

iniciar();
