// Lógica pura del consejo: sin DOM ni deska. Funciona en el panel (módulo ES)
// y en node (`node --test`). Cada función de escritura recibe el estado guardado,
// lo modifica en su lugar y devuelve { ok, ... } o { ok: false, error }.
//
// Definiciones de puntaje:
// - Ponderado de una opción en una evaluación = Σ peso × nota (notas 1–5),
//   normalizado a 0–100 con (p − 1) / 4 × 100.
// - Puntaje de un rol para una opción = promedio de esos ponderados en todas
//   las evaluaciones de ese rol donde apareció la opción (cada opción aparece
//   en n − 1 duelos por rol).
// - Puntaje general de una opción = promedio de sus puntajes entre los roles
//   que ya la evaluaron (cada rol pesa igual, evalúe cuanto evalúe).
// - Elo: todas empiezan en 1000; se recalcula repitiendo las evaluaciones en
//   orden con K = 32, así deshacer es exacto.
// - Favorita de un rol = la opción con su mayor puntaje (empate: más duelos ganados).
// - Desacuerdo: ninguna opción es favorita de más de la mitad de los roles,
//   o las dos primeras del ranking están a menos de 5 puntos (5 %) en el general.

import { SKILLS, ROLES_POR_DEFECTO } from './skills.js'

export const K = 32
export const ELO_INICIAL = 1000
const MARGEN_EMPATE = 5
const MAX_HISTORIAL = 20

export const estadoVacio = () => ({ decision: null, historial: [], rev: 0 })

const mal = (error) => ({ ok: false, error })
const texto = (v, max, min = 1) => typeof v === 'string' && v.trim().length >= min && v.length <= max

function bump(estado) {
  estado.rev = (estado.rev || 0) + 1
  return { ok: true, revision: 'r' + estado.rev }
}

function archivar(estado) {
  if (!estado.decision) return
  estado.historial = [estado.decision, ...(estado.historial || [])].slice(0, MAX_HISTORIAL)
  estado.decision = null
}

export function leerRoles() {
  return {
    roles: Object.entries(SKILLS).map(([id, s]) => ({ id, nombre: s.nombre, icono: s.icono })),
    criterios: Object.entries(SKILLS).flatMap(([rol, s]) => s.criterios.map((c) => ({ rol, ...c }))),
    preguntas: Object.entries(SKILLS).flatMap(([rol, s]) => s.preguntas.map((t) => ({ rol, texto: t }))),
  }
}

export function crearDecision(estado, input) {
  const { pregunta, contexto = '', opciones } = input || {}
  const roles = input?.roles?.length ? input.roles : ROLES_POR_DEFECTO
  if (!texto(pregunta, 300) || typeof contexto !== 'string' || contexto.length > 2000) return mal('invalid')
  if (!Array.isArray(opciones) || opciones.length < 2 || opciones.length > 6) return mal('invalid')
  const ids = new Set()
  for (const o of opciones) {
    if (!o || !texto(o.id, 40) || !texto(o.titulo, 120) || (o.descripcion != null && typeof o.descripcion !== 'string')) return mal('invalid')
    if (ids.has(o.id)) return mal('invalid')
    ids.add(o.id)
  }
  if (!Array.isArray(roles) || roles.length < 3 || roles.length > 8 || new Set(roles).size !== roles.length) return mal('invalid')
  if (roles.some((r) => !SKILLS[r])) return mal('invalid')

  const cola = []
  let n = 0
  for (let i = 0; i < opciones.length; i++)
    for (let j = i + 1; j < opciones.length; j++)
      for (const rol of roles) cola.push({ id: 'e' + ++n, rol, a: opciones[i].id, b: opciones[j].id })

  archivar(estado)
  estado.decision = {
    id: 'd' + Date.now().toString(36),
    pregunta: pregunta.trim(),
    contexto,
    opciones: opciones.map((o) => ({ id: o.id, titulo: o.titulo, descripcion: o.descripcion || '' })),
    roles: [...roles],
    cola,
    evaluaciones: [],
    acuerdo: null,
    creada: Date.now(),
  }
  return { ...bump(estado), decisionId: estado.decision.id }
}

const pendientes = (d) => {
  const hechas = new Set(d.evaluaciones.map((e) => e.id))
  return d.cola.filter((e) => !hechas.has(e.id))
}

export function siguiente(estado, rol) {
  const d = estado.decision
  if (!d) return { hayEvaluacion: false, restantes: 0, mensaje: 'No hay una decisión abierta. Crea una con crear_decision.' }
  const lista = pendientes(d).filter((e) => !rol || e.rol === rol)
  if (!lista.length)
    return {
      hayEvaluacion: false, decisionId: d.id, restantes: 0,
      mensaje: rol ? `No quedan evaluaciones para el rol ${rol}.` : 'No quedan evaluaciones. Revisa leer_desacuerdo y propone un acuerdo.',
    }
  const e = lista[0]
  const s = SKILLS[e.rol]
  const op = (id) => d.opciones.find((o) => o.id === id)
  return {
    hayEvaluacion: true,
    decisionId: d.id,
    evaluacionId: e.id,
    pregunta: d.pregunta,
    contexto: d.contexto,
    rol: e.rol,
    rolNombre: s.nombre,
    criterios: s.criterios.map(({ id, nombre, peso }) => ({ id, nombre, peso })),
    preguntas: [...s.preguntas],
    a: op(e.a),
    b: op(e.b),
    restantes: lista.length,
    mensaje: `Evalúa como ${s.nombre}: pon una nota de 1 a 5 a cada criterio para A y para B.`,
  }
}

// Ponderado 1–5 → 0–100.
export function ponderado(rol, notas) {
  const p = SKILLS[rol].criterios.reduce((suma, c) => suma + c.peso * notas[c.id], 0)
  return Math.round(((p - 1) / 4) * 1000) / 10
}

function notasValidas(rol, notas) {
  if (!notas || typeof notas !== 'object') return false
  const ids = SKILLS[rol].criterios.map((c) => c.id)
  const claves = Object.keys(notas)
  return claves.length === ids.length && ids.every((id) => Number.isInteger(notas[id]) && notas[id] >= 1 && notas[id] <= 5)
}

export function evaluar(estado, input) {
  const d = estado.decision
  if (!d) return mal('not_found')
  const e = d.cola.find((x) => x.id === input?.evaluacionId)
  if (!e) return mal('not_found')
  if (d.evaluaciones.some((x) => x.id === e.id)) return mal('conflict')
  const { rol, puntajes, ganador, razon } = input
  if (rol !== e.rol || !['a', 'b'].includes(ganador) || !texto(razon, 240)) return mal('invalid')
  if (!puntajes || !notasValidas(rol, puntajes.a) || !notasValidas(rol, puntajes.b)) return mal('invalid')
  d.evaluaciones.push({
    id: e.id, rol, a: e.a, b: e.b,
    puntajes: { a: { ...puntajes.a }, b: { ...puntajes.b } },
    pa: ponderado(rol, puntajes.a), pb: ponderado(rol, puntajes.b),
    ganador, razon: razon.trim(), t: Date.now(),
  })
  return { ...bump(estado), restantes: pendientes(d).length }
}

export function calcularElo(d) {
  const elo = Object.fromEntries(d.opciones.map((o) => [o.id, ELO_INICIAL]))
  for (const ev of d.evaluaciones) {
    const ra = elo[ev.a], rb = elo[ev.b]
    const ea = 1 / (1 + 10 ** ((rb - ra) / 400))
    const sa = ev.ganador === 'a' ? 1 : 0
    elo[ev.a] = ra + K * (sa - ea)
    elo[ev.b] = rb + K * (1 - sa - (1 - ea))
  }
  return elo
}

const promedio = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
const r1 = (x) => Math.round(x * 10) / 10

export function calcular(d) {
  const elo = calcularElo(d)
  const porRol = {}
  const victorias = {}
  for (const rol of d.roles) {
    const notas = {}
    victorias[rol] = {}
    for (const ev of d.evaluaciones.filter((x) => x.rol === rol)) {
      ;(notas[ev.a] ||= []).push(ev.pa)
      ;(notas[ev.b] ||= []).push(ev.pb)
      const g = ev.ganador === 'a' ? ev.a : ev.b
      victorias[rol][g] = (victorias[rol][g] || 0) + 1
    }
    porRol[rol] = Object.fromEntries(Object.entries(notas).map(([id, xs]) => [id, r1(promedio(xs))]))
  }
  const general = {}
  for (const o of d.opciones) {
    const xs = d.roles.map((r) => porRol[r][o.id]).filter((x) => x != null)
    if (xs.length) general[o.id] = r1(promedio(xs))
  }
  const favoritas = {}
  for (const rol of d.roles) {
    const ids = Object.keys(porRol[rol])
    if (!ids.length) continue
    ids.sort((x, y) => porRol[rol][y] - porRol[rol][x] || (victorias[rol][y] || 0) - (victorias[rol][x] || 0))
    favoritas[rol] = ids[0]
  }
  const ranking = d.opciones
    .map((o, i) => ({ id: o.id, titulo: o.titulo, elo: Math.round(elo[o.id]), puntajePonderado: general[o.id] ?? 0, i }))
    .sort((x, y) => y.puntajePonderado - x.puntajePonderado || y.elo - x.elo || x.i - y.i)
    .map(({ i, ...r }) => r)
  return { elo, porRol, general, favoritas, ranking }
}

function razonDe(d, rol, favorita) {
  const delRol = d.evaluaciones.filter((e) => e.rol === rol)
  const gano = delRol.filter((e) => (e.ganador === 'a' ? e.a : e.b) === favorita)
  return (gano.at(-1) || delRol.at(-1))?.razon || ''
}

export function desacuerdo(estado) {
  const d = estado.decision
  if (!d || !d.evaluaciones.length) return { hayDesacuerdo: false, opcionesEnDisputa: [], posiciones: [] }
  const c = calcular(d)
  const conVoto = Object.keys(c.favoritas)
  const votos = {}
  for (const id of Object.values(c.favoritas)) votos[id] = (votos[id] || 0) + 1
  const hayMayoria = Math.max(...Object.values(votos)) > conVoto.length / 2
  const [p1, p2] = c.ranking
  const cerca = !!p2 && p1.puntajePonderado - p2.puntajePonderado < MARGEN_EMPATE
  const disputa = new Set()
  if (cerca) [p1.id, p2.id].forEach((id) => disputa.add(id))
  if (!hayMayoria) Object.keys(votos).forEach((id) => disputa.add(id))
  return {
    hayDesacuerdo: cerca || !hayMayoria,
    opcionesEnDisputa: c.ranking.map((r) => r.id).filter((id) => disputa.has(id)),
    posiciones: conVoto.map((rol) => ({ rol, prefiere: c.favoritas[rol], razonPrincipal: razonDe(d, rol, c.favoritas[rol]) })),
  }
}

export function fase(estado) {
  const d = estado.decision
  if (!d) return 'sin-decision'
  if (d.acuerdo) return 'acordada'
  if (pendientes(d).length) return 'evaluando'
  return desacuerdo(estado).hayDesacuerdo ? 'en-desacuerdo' : 'por-acordar'
}

export function resultado(estado) {
  const d = estado.decision
  if (!d) return { pregunta: '', estado: 'sin-decision', total: 0, hechas: 0, ranking: [], matriz: [], disidencias: [] }
  const c = calcular(d)
  const elegida = d.acuerdo?.opcionElegida || c.ranking[0]?.id
  const out = {
    pregunta: d.pregunta,
    estado: fase(estado),
    total: d.cola.length,
    hechas: d.evaluaciones.length,
    ranking: c.ranking,
    matriz: d.roles.flatMap((rol) => Object.entries(c.porRol[rol]).map(([opcion, puntaje]) => ({ rol, opcion, puntaje }))),
    disidencias: d.evaluaciones.length
      ? Object.entries(c.favoritas).filter(([, f]) => f !== elegida).map(([rol, f]) => ({ rol, razon: razonDe(d, rol, f) }))
      : [],
  }
  if (d.acuerdo) {
    const { opcionElegida, condiciones, rolesQueCeden, justificacion } = d.acuerdo
    out.acuerdo = { opcionElegida, condiciones, rolesQueCeden, justificacion }
  }
  return out
}

export function proponerAcuerdo(estado, input) {
  const d = estado.decision
  if (!d) return mal('not_found')
  const { opcionElegida, condiciones, rolesQueCeden = [], justificacion } = input || {}
  if (!d.opciones.some((o) => o.id === opcionElegida)) return mal('invalid')
  if (!Array.isArray(condiciones) || condiciones.length < 1 || condiciones.length > 5 || !condiciones.every((x) => texto(x, 200))) return mal('invalid')
  if (!Array.isArray(rolesQueCeden) || rolesQueCeden.some((r) => !d.roles.includes(r))) return mal('invalid')
  if (!texto(justificacion, 600)) return mal('invalid')
  if (pendientes(d).length || d.acuerdo) return mal('conflict')
  d.acuerdo = {
    opcionElegida,
    condiciones: condiciones.map((x) => x.trim()),
    rolesQueCeden: [...new Set(rolesQueCeden)],
    justificacion: justificacion.trim(),
    t: Date.now(),
  }
  return bump(estado)
}

export function deshacer(estado) {
  const d = estado.decision
  if (!d || !d.evaluaciones.length) return mal('not_found')
  d.evaluaciones.pop()
  d.acuerdo = null // el acuerdo dependía de la cola completa
  return bump(estado)
}

export function reiniciar(estado) {
  archivar(estado)
  return bump(estado)
}

// Notas plausibles para probar sin agentes. `sesgo[rol][opcion]` (1–5) es la
// tendencia de ese rol; sin sesgo usa 3. rng: () => [0, 1).
export function simularEvaluacion(d, ev, sesgo = {}, rng = Math.random) {
  const nota = (op) => {
    const base = sesgo[ev.rol]?.[op] ?? 3
    return Object.fromEntries(
      SKILLS[ev.rol].criterios.map((c) => [c.id, Math.max(1, Math.min(5, Math.round(base + (rng() * 2 - 1) * 0.9)))]),
    )
  }
  const a = nota(ev.a), b = nota(ev.b)
  const pa = ponderado(ev.rol, a), pb = ponderado(ev.rol, b)
  const ganador = pa === pb ? (rng() < 0.5 ? 'a' : 'b') : pa > pb ? 'a' : 'b'
  const g = ganador === 'a' ? a : b, p = ganador === 'a' ? b : a
  const mejores = SKILLS[ev.rol].criterios
    .map((c) => ({ n: c.nombre.toLowerCase(), dif: g[c.id] - p[c.id], peso: c.peso }))
    .sort((x, y) => y.dif - x.dif || y.peso - x.peso)
    .slice(0, 2)
    .map((x) => x.n)
  return { evaluacionId: ev.id, rol: ev.rol, puntajes: { a, b }, ganador, razon: `Mejor en ${mejores.join(' y en ')}.` }
}

export { pendientes }
