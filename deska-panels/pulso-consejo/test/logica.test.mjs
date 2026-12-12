// node --test deska-panels/pulso-consejo/test/
import test from 'node:test'
import assert from 'node:assert/strict'
import * as L from '../logica.js'
import { SKILLS } from '../skills.js'

const OPCIONES = [
  { id: 'A', titulo: 'Una sola página', descripcion: '' },
  { id: 'B', titulo: 'Pasos con progreso', descripcion: '' },
  { id: 'C', titulo: 'Pago exprés', descripcion: '' },
]
const ROLES = ['frontend', 'backend', 'usuario-nuevo']

function nueva(roles = ROLES) {
  const s = L.estadoVacio()
  assert.equal(L.crearDecision(s, { pregunta: '¿Qué checkout?', contexto: '', opciones: OPCIONES, roles }).ok, true)
  return s
}

// Notas iguales en todos los criterios del rol.
const parejo = (rol, n) => Object.fromEntries(SKILLS[rol].criterios.map((c) => [c.id, n]))

// Cada rol prefiere una opción: nota 5 a la preferida, 2 a las demás.
function votar(s, ev, prefiere) {
  const na = ev.a.id === prefiere ? 5 : 2, nb = ev.b.id === prefiere ? 5 : 2
  return L.evaluar(s, {
    evaluacionId: ev.evaluacionId, rol: ev.rol,
    puntajes: { a: parejo(ev.rol, na), b: parejo(ev.rol, nb) },
    ganador: na >= nb ? 'a' : 'b', razon: 'Mejor para mi rol.',
  })
}

function completar(s, preferencias) {
  // Tres "agentes" intercalados, uno por rol.
  let vivos = Object.keys(preferencias)
  while (vivos.length) {
    vivos = vivos.filter((rol) => {
      const ev = L.siguiente(s, rol)
      if (!ev.hayEvaluacion) return false
      assert.equal(votar(s, ev, preferencias[rol]).ok, true)
      return true
    })
  }
}

test('crear: 3 opciones × 3 roles = 9 evaluaciones', () => {
  const s = nueva()
  assert.equal(s.decision.cola.length, 9)
  assert.deepEqual(L.calcularElo(s.decision), { A: 1000, B: 1000, C: 1000 })
  assert.equal(L.siguiente(s).restantes, 9)
  assert.equal(L.siguiente(s, 'backend').restantes, 3)
})

test('crear: roles por defecto y validaciones', () => {
  const s = L.estadoVacio()
  L.crearDecision(s, { pregunta: 'x', opciones: OPCIONES })
  assert.equal(s.decision.roles.length, 5)
  assert.equal(s.decision.cola.length, 15)
  assert.equal(L.crearDecision(s, { pregunta: 'x', opciones: OPCIONES.slice(0, 1) }).error, 'invalid')
  assert.equal(L.crearDecision(s, { pregunta: 'x', opciones: OPCIONES, roles: ['frontend', 'backend'] }).error, 'invalid')
  assert.equal(L.crearDecision(s, { pregunta: 'x', opciones: OPCIONES, roles: ['frontend', 'backend', 'chef'] }).error, 'invalid')
})

test('paralelo por rol: cada agente solo ve su rol y la cola se vacía', () => {
  const s = nueva()
  completar(s, { frontend: 'A', backend: 'A', 'usuario-nuevo': 'B' })
  assert.equal(s.decision.evaluaciones.length, 9)
  assert.ok(s.decision.evaluaciones.every((e, i, xs) => xs.findIndex((x) => x.id === e.id) === i))
  assert.equal(L.siguiente(s).hayEvaluacion, false)
  assert.equal(L.siguiente(s).restantes, 0)
})

test('conflict, invalid y not_found', () => {
  const s = nueva()
  const ev = L.siguiente(s, 'frontend')
  assert.equal(votar(s, ev, 'A').ok, true)
  assert.equal(votar(s, ev, 'A').error, 'conflict')
  const otra = L.siguiente(s, 'frontend')
  const base = { evaluacionId: otra.evaluacionId, rol: 'frontend', ganador: 'a', razon: 'ok' }
  // criterios de otro rol
  assert.equal(L.evaluar(s, { ...base, puntajes: { a: parejo('backend', 3), b: parejo('backend', 3) } }).error, 'invalid')
  // rol que no coincide
  assert.equal(L.evaluar(s, { ...base, rol: 'backend', puntajes: { a: parejo('backend', 3), b: parejo('backend', 3) } }).error, 'invalid')
  // nota fuera de rango
  assert.equal(L.evaluar(s, { ...base, puntajes: { a: parejo('frontend', 6), b: parejo('frontend', 3) } }).error, 'invalid')
  // falta un criterio
  const { accesibilidad, ...incompleta } = parejo('frontend', 3)
  assert.equal(L.evaluar(s, { ...base, puntajes: { a: incompleta, b: parejo('frontend', 3) } }).error, 'invalid')
  assert.equal(L.evaluar(s, { ...base, evaluacionId: 'e999', puntajes: {} }).error, 'not_found')
  assert.equal(L.evaluar(L.estadoVacio(), base).error, 'not_found')
})

test('ponderado y Elo con K = 32', () => {
  const s = nueva()
  const ev = L.siguiente(s, 'frontend') // A vs B
  const notasA = { accesibilidad: 5, rendimiento: 3, consistencia_visual: 4, mantenibilidad: 1 }
  L.evaluar(s, { evaluacionId: ev.evaluacionId, rol: 'frontend', puntajes: { a: notasA, b: parejo('frontend', 3) }, ganador: 'a', razon: 'x' })
  // 0.3·5 + 0.25·3 + 0.25·4 + 0.2·1 = 3.45 → (3.45−1)/4·100 = 61.25
  assert.equal(s.decision.evaluaciones[0].pa, 61.3)
  assert.equal(s.decision.evaluaciones[0].pb, 50)
  let elo = L.calcularElo(s.decision)
  assert.equal(elo.A, 1016)
  assert.equal(elo.B, 984)
  const ev2 = L.siguiente(s, 'backend') // A vs B, B gana
  L.evaluar(s, { evaluacionId: ev2.evaluacionId, rol: 'backend', puntajes: { a: parejo('backend', 2), b: parejo('backend', 4) }, ganador: 'b', razon: 'x' })
  elo = L.calcularElo(s.decision)
  const ea = 1 / (1 + 10 ** ((984 - 1016) / 400))
  assert.ok(Math.abs(elo.A - (1016 - 32 * ea)) < 1e-9)
  assert.ok(Math.abs(elo.A + elo.B + elo.C - 3000) < 1e-9)
})

test('sin desacuerdo cuando la mayoría prefiere una opción con ventaja', () => {
  const s = nueva()
  completar(s, { frontend: 'A', backend: 'A', 'usuario-nuevo': 'B' })
  const d = L.desacuerdo(s)
  assert.equal(d.hayDesacuerdo, false)
  assert.equal(L.fase(s), 'por-acordar')
  assert.deepEqual(d.posiciones.map((p) => p.prefiere), ['A', 'A', 'B'])
  const r = L.resultado(s)
  assert.equal(r.ranking[0].id, 'A')
  assert.equal(r.matriz.length, 9)
  assert.deepEqual(r.disidencias.map((x) => x.rol), ['usuario-nuevo'])
})

test('desacuerdo cuando cada rol prefiere una opción distinta', () => {
  const s = nueva()
  completar(s, { frontend: 'A', backend: 'B', 'usuario-nuevo': 'C' })
  const d = L.desacuerdo(s)
  assert.equal(d.hayDesacuerdo, true)
  assert.deepEqual([...d.opcionesEnDisputa].sort(), ['A', 'B', 'C'])
  assert.equal(L.fase(s), 'en-desacuerdo')
})

test('acuerdo: conflict con cola pendiente, invalid, luego acordada', () => {
  const s = nueva()
  const ok = { opcionElegida: 'A', condiciones: ['Agregar resumen del pedido'], rolesQueCeden: ['usuario-nuevo'], justificacion: 'Gana en accesibilidad.' }
  assert.equal(L.proponerAcuerdo(s, ok).error, 'conflict')
  completar(s, { frontend: 'A', backend: 'B', 'usuario-nuevo': 'C' })
  assert.equal(L.proponerAcuerdo(s, { ...ok, opcionElegida: 'Z' }).error, 'invalid')
  assert.equal(L.proponerAcuerdo(s, { ...ok, condiciones: [] }).error, 'invalid')
  assert.equal(L.proponerAcuerdo(s, { ...ok, rolesQueCeden: ['marketing'] }).error, 'invalid')
  assert.equal(L.proponerAcuerdo(s, ok).ok, true)
  assert.equal(L.fase(s), 'acordada')
  assert.equal(L.proponerAcuerdo(s, ok).error, 'conflict')
  const r = L.resultado(s)
  assert.equal(r.acuerdo.opcionElegida, 'A')
  assert.deepEqual(r.disidencias.map((x) => x.rol), ['backend', 'usuario-nuevo'])
})

test('deshacer quita la última evaluación, recalcula Elo y borra el acuerdo', () => {
  const s = nueva()
  completar(s, { frontend: 'A', backend: 'A', 'usuario-nuevo': 'A' })
  L.proponerAcuerdo(s, { opcionElegida: 'A', condiciones: ['x'], justificacion: 'y' })
  const antes = L.calcularElo({ ...s.decision, evaluaciones: s.decision.evaluaciones.slice(0, 8) })
  assert.equal(L.deshacer(s).ok, true)
  assert.equal(s.decision.evaluaciones.length, 8)
  assert.equal(s.decision.acuerdo, null)
  assert.deepEqual(L.calcularElo(s.decision), antes)
  assert.equal(L.siguiente(s).restantes, 1)
  assert.equal(L.deshacer(L.estadoVacio()).error, 'not_found')
})

test('reiniciar guarda la decisión en el historial', () => {
  const s = nueva()
  const id = s.decision.id
  assert.equal(L.reiniciar(s).ok, true)
  assert.equal(s.decision, null)
  assert.equal(s.historial[0].id, id)
  assert.equal(L.resultado(s).estado, 'sin-decision')
  assert.equal(L.evaluar(s, { evaluacionId: 'e1' }).error, 'not_found')
})

test('simular completa la cola con notas válidas', () => {
  const s = nueva()
  let ev
  while ((ev = L.pendientes(s.decision)[0])) assert.equal(L.evaluar(s, L.simularEvaluacion(s.decision, ev, { frontend: { A: 5 } })).ok, true)
  assert.equal(L.resultado(s).hechas, 9)
})

test('leerRoles expone 8 roles con pesos que suman 1', () => {
  const r = L.leerRoles()
  assert.equal(r.roles.length, 8)
  for (const rol of r.roles) {
    const suma = r.criterios.filter((c) => c.rol === rol.id).reduce((a, c) => a + c.peso, 0)
    assert.ok(Math.abs(suma - 1) < 1e-9, rol.id)
  }
})
