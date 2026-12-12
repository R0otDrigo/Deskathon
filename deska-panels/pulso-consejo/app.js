// Pulso Consejo: puente entre Deska (acciones de agente, storage) y la lógica pura.
import * as L from './logica.js'
import { SKILLS } from './skills.js'

const CLAVE = 'consejo'
const ESCRITURAS = new Set(['crear_decision', 'evaluar', 'proponer_acuerdo', 'reiniciar'])
const ERRORES = new Set(['invalid', 'conflict', 'not_found', 'failed'])
const FASES = {
  'sin-decision': 'Sin decisión',
  evaluando: 'Evaluando',
  'en-desacuerdo': 'En desacuerdo',
  'por-acordar': 'Lista para acordar',
  acordada: 'Acordada',
}

const $ = (id) => document.getElementById(id)

await deska.ready()

// ---- Estado: una sola cola en memoria para que agentes en paralelo no se pisen.
// shortcut: otra copia del panel abierta puede escribir a la vez; Deska no da bloqueo entre copias.
let cadena = Promise.resolve()
function enCola(fn) {
  const p = cadena.then(fn)
  cadena = p.catch(() => {})
  return p
}
const cargar = async () => (await deska.storage.get(CLAVE)) ?? L.estadoVacio()

// Lee, aplica fn y guarda si fn cambió algo con éxito. Siempre redibuja.
function operar(fn, escribe) {
  return enCola(async () => {
    const s = await cargar()
    const r = fn(s)
    if (escribe && r?.ok) await deska.storage.set(CLAVE, s)
    dibujar(s)
    return r
  })
}

// ---- Acciones de agente
const ACCIONES = {
  crear_decision: (s, i) => L.crearDecision(s, i),
  leer_roles: () => L.leerRoles(),
  leer_siguiente_evaluacion: (s, i) => L.siguiente(s, i.rol),
  evaluar: (s, i) => L.evaluar(s, i),
  leer_desacuerdo: (s) => L.desacuerdo(s),
  proponer_acuerdo: (s, i) => L.proponerAcuerdo(s, i),
  leer_resultado: (s) => L.resultado(s),
  reiniciar: (s) => L.reiniciar(s),
}

// Las escrituras solo pueden responder ok, revision y error.
const respuestaEscritura = (r) =>
  r?.ok ? { ok: true, revision: r.revision } : { ok: false, error: ERRORES.has(r?.error) ? r.error : 'failed' }

deska.on('agent.action', async ({ callId, action, input }) => {
  let resultado
  try {
    const fn = ACCIONES[action]
    if (!fn) resultado = { ok: false, error: 'invalid' }
    else {
      const escribe = ESCRITURAS.has(action)
      const r = await operar((s) => fn(s, input || {}), escribe)
      resultado = escribe ? respuestaEscritura(r) : r
    }
  } catch (err) {
    console.warn('Pulso Consejo: la acción falló', action, err)
    resultado = { ok: false, error: 'failed' }
  }
  try {
    await deska.agent.respond(callId, resultado)
  } catch (err) {
    console.warn('Pulso Consejo: Deska no aceptó la respuesta', action, err?.code)
  }
})

// Otra copia del panel guardó algo: volver a leer.
deska.on('storage', () => operar(() => null, false))

// ---- Interfaz
const el = (tag, props = {}, ...hijos) => {
  const n = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v
    else if (k === 'style') n.style.cssText = v
    else n.setAttribute(k, v)
  }
  for (const h of hijos.flat()) if (h != null && h !== false) n.append(h)
  return n
}
const rolNombre = (r) => SKILLS[r]?.nombre ?? r
const rolIcono = (r) => SKILLS[r]?.icono ?? '•'

function avisar(texto, tono = '') {
  $('aviso').textContent = texto
  $('aviso').dataset.tono = tono
}

let ultimas = new Set()

function dibujar(s) {
  const d = s.decision
  const res = L.resultado(s)
  const hay = !!d
  $('tablero').hidden = !hay
  $('vacio').hidden = hay
  $('pregunta').textContent = hay ? d.pregunta : 'Pulso Consejo'
  $('estado').dataset.fase = res.estado
  $('estado-texto').textContent = FASES[res.estado]
  $('progreso').textContent = `${res.hechas} de ${res.total} evaluaciones`
  $('barra').setAttribute('aria-valuemax', res.total)
  $('barra').setAttribute('aria-valuenow', res.hechas)
  $('barra-relleno').style.width = res.total ? `${(res.hechas / res.total) * 100}%` : '0'
  $('b-deshacer').disabled = !hay || !d.evaluaciones.length || simulando
  $('b-simular').disabled = !hay || res.hechas === res.total || simulando
  $('b-reiniciar').disabled = !hay || simulando
  $('b-ejemplo').disabled = simulando
  dibujarPrompt(d)
  if (!hay) return
  const calc = L.calcular(d)
  dibujarRanking(d, res)
  dibujarMatriz(d, calc)
  dibujarCierre(s, d, res)
  dibujarFeed(d)
}

const letra = (d, id) => {
  const i = d.opciones.findIndex((o) => o.id === id)
  return id.length <= 2 ? id : String.fromCharCode(65 + i)
}
const titulo = (d, id) => d.opciones.find((o) => o.id === id)?.titulo ?? id

// Ranking con FLIP: mide, reordena, anima desde la posición vieja.
function dibujarRanking(d, res) {
  const lista = $('ranking')
  const antes = new Map([...lista.children].map((n) => [n.dataset.id, n.getBoundingClientRect().top]))
  const nodos = new Map([...lista.children].map((n) => [n.dataset.id, n]))
  const hayVotos = res.hechas > 0
  const filas = res.ranking.map((r, i) => {
    let n = nodos.get(r.id)
    if (!n || n.dataset.decision !== d.id) {
      n = el('li', { class: 'fila' },
        el('span', { class: 'letra', 'aria-hidden': 'true' }),
        el('span', { class: 'nombre' }),
        el('span', { class: 'cifra' }),
        el('span', { class: 'pista' }, el('i')),
        el('span', { class: 'elo' }))
      n.dataset.id = r.id
      n.dataset.decision = d.id
    }
    n.classList.toggle('lider', hayVotos && i === 0)
    n.querySelector('.letra').textContent = letra(d, r.id)
    n.querySelector('.nombre').textContent = r.titulo
    n.querySelector('.cifra').textContent = hayVotos ? Math.round(r.puntajePonderado) : '–'
    const jugados = d.evaluaciones.filter((e) => e.a === r.id || e.b === r.id)
    const ganados = jugados.filter((e) => (e.ganador === 'a' ? e.a : e.b) === r.id).length
    n.querySelector('.elo').textContent = jugados.length ? `ganó ${ganados} de ${jugados.length} duelos` : ''
    n.querySelector('.pista i').style.width = `${r.puntajePonderado}%`
    n.setAttribute('aria-label', `${i + 1}. ${r.titulo}: ${Math.round(r.puntajePonderado)} de 100`)
    return n
  })
  lista.replaceChildren(...filas)
  for (const n of filas) {
    const y0 = antes.get(n.dataset.id)
    if (y0 == null) continue
    const dy = y0 - n.getBoundingClientRect().top
    if (!dy) continue
    n.style.transition = 'none'
    n.style.transform = `translateY(${dy}px)`
    requestAnimationFrame(() => {
      n.style.transition = 'transform .45s cubic-bezier(.2,.7,.2,1)'
      n.style.transform = ''
    })
  }
}

function dibujarMatriz(d, calc) {
  const t = $('matriz')
  const cab = el('tr', {}, el('th', { scope: 'col' }),
    d.opciones.map((o) => el('th', { scope: 'col', title: o.titulo }, letra(d, o.id))))
  const filas = d.roles.map((rol) =>
    el('tr', {},
      el('th', { scope: 'row' }, el('span', { class: 'ico', 'aria-hidden': 'true' }, rolIcono(rol)), rolNombre(rol)),
      d.opciones.map((o) => {
        const v = calc.porRol[rol][o.id]
        if (v == null) return el('td', { class: 'vacia', title: 'Aún sin evaluar' }, '·')
        const fav = calc.favoritas[rol] === o.id
        // Escala desde 30: por debajo casi no se distingue en el mapa.
        const k = Math.max(0, Math.min(1, (v - 30) / 70))
        return el('td', {
          class: [k > 0.6 ? 'fuerte' : '', fav ? 'favorita' : ''].join(' ').trim(),
          style: `--v:${k.toFixed(3)}`,
          title: `${rolNombre(rol)} da ${Math.round(v)} a ${o.titulo}${fav ? ' (su favorita)' : ''}`,
        }, String(Math.round(v)))
      })))
  t.replaceChildren(el('thead', {}, cab), el('tbody', {}, filas))
}

function dibujarCierre(s, d, res) {
  const c = $('cierre')
  c.className = 'bloque cierre'
  if (d.acuerdo) {
    const a = d.acuerdo
    c.classList.add('acordada')
    c.replaceChildren(
      el('h2', {}, 'Acuerdo del consejo'),
      el('div', { class: 'elegida' }, el('span', { class: 'letra' }, letra(d, a.opcionElegida)), el('h3', {}, titulo(d, a.opcionElegida))),
      el('p', { class: 'etiqueta' }, 'Con estas condiciones'),
      el('ul', {}, a.condiciones.map((x) => el('li', {}, x))),
      a.rolesQueCeden.length ? el('p', { class: 'etiqueta' }, 'Roles que cedieron') : '',
      a.rolesQueCeden.length ? el('div', { class: 'chips' }, a.rolesQueCeden.map((r) => el('span', { class: 'chip' }, `${rolIcono(r)} ${rolNombre(r)}`))) : '',
      el('p', { class: 'cita' }, a.justificacion),
    )
    return
  }
  const des = L.desacuerdo(s)
  if (res.estado === 'en-desacuerdo' || res.estado === 'por-acordar') {
    c.classList.add(des.hayDesacuerdo ? 'disputa' : 'acordada')
    c.replaceChildren(
      el('h2', {}, des.hayDesacuerdo ? 'El consejo está dividido' : 'Hay una favorita clara'),
      el('p', { class: 'cita' }, des.hayDesacuerdo
        ? `En disputa: ${des.opcionesEnDisputa.map((id) => titulo(d, id)).join(', ')}. Pide a un agente que proponga un acuerdo con condiciones.`
        : `${titulo(d, res.ranking[0].id)} lidera. Pide a un agente que proponga el acuerdo.`),
      el('ul', { class: 'posiciones' }, des.posiciones.map((p) =>
        el('li', {}, el('span', { 'aria-hidden': 'true' }, rolIcono(p.rol)),
          el('span', {}, `${rolNombre(p.rol)} prefiere ${letra(d, p.prefiere)}`),
          el('span', { class: 'razon' }, p.razonPrincipal)))),
    )
    return
  }
  const quedan = res.total - res.hechas
  c.replaceChildren(
    el('h2', {}, 'Acuerdo'),
    el('p', { class: 'cita' }, `Faltan ${quedan} ${quedan === 1 ? 'evaluación' : 'evaluaciones'}. Cuando terminen verás aquí si el consejo está de acuerdo o dividido.`),
  )
}

function dibujarFeed(d) {
  const f = $('feed')
  const evs = [...d.evaluaciones].reverse()
  if (!evs.length) {
    f.replaceChildren(el('li', { class: 'vacio-feed' }, 'Aún no vota nadie. Las evaluaciones de los agentes aparecerán aquí.'))
    ultimas = new Set()
    return
  }
  f.replaceChildren(...evs.map((e) => {
    const g = e.ganador === 'a' ? e.a : e.b, p = e.ganador === 'a' ? e.b : e.a
    const pg = e.ganador === 'a' ? e.pa : e.pb, pp = e.ganador === 'a' ? e.pb : e.pa
    const li = el('li', { class: ultimas.size && !ultimas.has(e.id) ? 'nuevo' : '' },
      el('span', { 'aria-hidden': 'true' }, rolIcono(e.rol)),
      el('span', {}, `${rolNombre(e.rol)} prefirió ${letra(d, g)}: `, e.razon.replace(/\.$/, '')),
      el('span', { class: 'marcador' }, el('b', {}, `${letra(d, g)} ${Math.round(pg)}`), ` contra ${letra(d, p)} ${Math.round(pp)}`))
    return li
  }))
  ultimas = new Set(d.evaluaciones.map((e) => e.id))
}

// ---- Prompt para agentes
const PROMPT = (rol) =>
  `Usa Pulso Consejo: toma el rol ${rol}, lee la siguiente evaluación, aplica la skill del rol, evalúa y repite hasta que no queden. Al final, revisa si hay desacuerdo y propone un acuerdo.`

function dibujarPrompt(d) {
  const sel = $('rol-prompt')
  const roles = d?.roles ?? Object.keys(SKILLS)
  const actual = sel.value
  if (sel.dataset.roles !== roles.join()) {
    sel.replaceChildren(...roles.map((r) => el('option', { value: r }, `${rolIcono(r)} ${rolNombre(r)}`)))
    sel.dataset.roles = roles.join()
    if (roles.includes(actual)) sel.value = actual
  }
  $('prompt').value = PROMPT(sel.value)
}
$('rol-prompt').addEventListener('change', () => ($('prompt').value = PROMPT($('rol-prompt').value)))
$('b-copiar').addEventListener('click', async () => {
  try {
    await deska.clipboard.write($('prompt').value)
    avisar('Texto copiado. Pégalo en la tarea del agente.')
  } catch {
    // Sin permiso de portapapeles: dejamos el texto seleccionado para Ctrl+C.
    $('prompt').focus()
    $('prompt').select()
    avisar('Texto seleccionado. Cópialo con Ctrl+C.')
  }
})

// ---- Ejemplo y simulación (sin agentes)
const EJEMPLO = {
  pregunta: '¿Qué diseño usamos para el checkout?',
  contexto: 'Tienda online pequeña en Lima. Hoy la mitad de la gente abandona el carrito en el pago.',
  opciones: [
    { id: 'A', titulo: 'Una sola página', descripcion: 'Datos, envío y pago en una pantalla larga.' },
    { id: 'B', titulo: 'Pasos con barra de avance', descripcion: 'Tres pasos cortos: datos, envío y pago.' },
    { id: 'C', titulo: 'Pago exprés con billetera', descripcion: 'Pagar con Yape, Plin o tarjeta guardada en un toque.' },
  ],
  roles: ['usuario-nuevo', 'frontend', 'backend', 'ux-diseno', 'producto'],
}
// Tendencia de cada rol (1–5): divide al consejo para mostrar el desacuerdo.
const SESGO = {
  'usuario-nuevo': { A: 3, B: 4.3, C: 3.6 },
  frontend: { A: 4.2, B: 3.5, C: 3.2 },
  backend: { A: 4, B: 3.7, C: 2.6 },
  'ux-diseno': { A: 3.3, B: 4.3, C: 3.9 },
  producto: { A: 3.2, B: 3.6, C: 4.4 },
}

let simulando = false

$('b-ejemplo').addEventListener('click', async () => {
  const r = await operar((s) => L.crearDecision(s, EJEMPLO), true)
  avisar(r.ok ? 'Ejemplo cargado. Pide a tus agentes que evalúen o pulsa Simular evaluaciones.' : 'No se pudo cargar el ejemplo.', r.ok ? '' : 'error')
})

$('b-simular').addEventListener('click', async () => {
  simulando = true
  avisar('Simulando: un agente por rol evalúa en paralelo.')
  try {
    // Un "agente" por rol, todos a la vez, como lo harían en Deska.
    const s0 = await enCola(cargar)
    const roles = s0.decision?.roles ?? []
    const espera = (ms) => new Promise((r) => setTimeout(r, ms))
    await Promise.all(roles.map(async (rol, i) => {
      await espera(i * 90)
      for (;;) {
        const r = await operar((s) => {
          const ev = s.decision && L.pendientes(s.decision).find((e) => e.rol === rol)
          return ev ? L.evaluar(s, L.simularEvaluacion(s.decision, ev, SESGO)) : { ok: false, fin: true }
        }, true)
        if (!r.ok) break
        await espera(380 + Math.random() * 260)
      }
    }))
    avisar('Simulación lista. Revisa la matriz y si hay desacuerdo.')
  } finally {
    simulando = false
    operar(() => null, false)
  }
})

$('b-deshacer').addEventListener('click', async () => {
  const r = await operar((s) => L.deshacer(s), true)
  avisar(r.ok ? 'Se quitó la última evaluación.' : 'No hay evaluaciones para deshacer.', r.ok ? '' : 'error')
})

$('b-reiniciar').addEventListener('click', async () => {
  const r = await operar((s) => L.reiniciar(s), true)
  if (r.ok) avisar('La decisión pasó al historial. El consejo está libre para otra.')
})

operar(() => null, false)
