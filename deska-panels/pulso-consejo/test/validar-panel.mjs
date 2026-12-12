// Valida panel.json con las reglas de deska.dev/docs/panel-manifest y /docs/panel-mcp.
// Uso: node deska-panels/pulso-consejo/test/validar-panel.mjs
import { readFileSync } from 'node:fs'

const m = JSON.parse(readFileSync(new URL('../panel.json', import.meta.url), 'utf8'))
const errores = []
const err = (x) => errores.push(x)
const RARO = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤﻿]/

const TOP = ['schema', 'id', 'name', 'version', 'description', 'author', 'icon', 'color', 'category', 'permissions', 'network', 'embeds', 'agent', 'sdk', 'contributes']
for (const k of Object.keys(m)) if (!TOP.includes(k)) err(`clave desconocida: ${k}`)
if (m.schema !== 1) err('schema debe ser 1')
if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(m.id)) err('id inválido')
if (![...m.description].length || [...m.description].length > 140) err('description > 140')
if (!['productivity', 'media', 'dev', 'ambient', 'other'].includes(m.category)) err('category')
if (!(m.sdk >= 8)) err('sdk debe ser >= 8 para summary')
if (!m.permissions.includes('agent')) err('falta permiso agent')
if (m.permissions.includes('open-url') || m.permissions.includes('account')) err('agent no admite open-url ni account')
for (const k of ['network', 'embeds', 'signedInEmbeds', 'account']) if (m[k] !== undefined && !(Array.isArray(m[k]) && !m[k].length)) err(`agent no admite ${k}`)
if (!m.contributes?.panel?.entry) err('falta contributes.panel.entry')

const a = m.agent
for (const k of Object.keys(a)) if (!['summary', 'actions'].includes(k)) err(`agent.${k} desconocida`)
if (typeof a.summary !== 'string' || a.summary.length < 1 || a.summary.length > 200 || RARO.test(a.summary)) err('summary')
if (!Array.isArray(a.actions) || a.actions.length < 1 || a.actions.length > 16) err('actions 1..16')
const nombres = new Set()

function schema(s, ruta, nivel, esInput) {
  if (nivel > 4) return err(`${ruta}: más de 4 niveles`)
  if (!s || typeof s.type !== 'string') return err(`${ruta}: type debe ser un solo tipo`)
  const comunes = ['type', 'description']
  const permitidas = {
    object: ['properties', 'required', 'additionalProperties'],
    string: ['maxLength', 'enum', 'format'],
    number: ['minimum', 'maximum'], integer: ['minimum', 'maximum'],
    boolean: [], array: ['items', 'maxItems'],
  }[s.type]
  if (!permitidas) return err(`${ruta}: tipo ${s.type} no permitido`)
  for (const k of Object.keys(s)) if (![...comunes, ...permitidas].includes(k)) err(`${ruta}: palabra ${k} no permitida`)
  if (s.description !== undefined && (s.description.length < 1 || s.description.length > 200)) err(`${ruta}: description`)
  if (s.type === 'object') {
    const props = s.properties || {}
    if (Object.keys(props).length > 32) err(`${ruta}: más de 32 propiedades`)
    if (s.additionalProperties !== undefined && s.additionalProperties !== false) err(`${ruta}: additionalProperties`)
    for (const r of s.required || []) if (!(r in props)) err(`${ruta}: required ${r} no existe`)
    for (const [k, v] of Object.entries(props)) {
      if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(k)) err(`${ruta}.${k}: nombre de propiedad`)
      schema(v, `${ruta}.${k}`, nivel + 1, esInput)
    }
  }
  if (s.type === 'string') {
    if (!Number.isInteger(s.maxLength) || s.maxLength < 1 || s.maxLength > 4000) err(`${ruta}: maxLength`)
    if (s.enum) {
      if (s.enum.length < 1 || s.enum.length > 50 || new Set(s.enum).size !== s.enum.length) err(`${ruta}: enum`)
      for (const v of s.enum) if (!/^[A-Za-z0-9 ._-]{1,64}$/.test(v) || v.length > s.maxLength) err(`${ruta}: enum ${v}`)
    }
    if (s.format && s.format !== (esInput ? 'deska-image' : 'deska-file')) err(`${ruta}: format`)
  }
  if (s.type === 'array') {
    if (!Number.isInteger(s.maxItems) || s.maxItems < 1 || s.maxItems > 100) err(`${ruta}: maxItems`)
    schema(s.items, `${ruta}[]`, nivel + 1, esInput)
  }
}

for (const x of a.actions) {
  for (const k of Object.keys(x)) if (!['name', 'description', 'kind', 'input', 'output'].includes(k)) err(`${x.name}: clave ${k}`)
  if (!/^[a-z][a-z0-9_]{0,39}$/.test(x.name) || nombres.has(x.name)) err(`${x.name}: nombre`)
  nombres.add(x.name)
  if (typeof x.description !== 'string' || x.description.length < 1 || x.description.length > 300 || RARO.test(x.description)) err(`${x.name}: description (${x.description?.length})`)
  if (!['read', 'write'].includes(x.kind)) err(`${x.name}: kind`)
  if (x.input?.type !== 'object') err(`${x.name}: input debe ser object`)
  else schema(x.input, `${x.name}.input`, 1, true)
  if (x.kind === 'read') {
    if (x.output?.type !== 'object') err(`${x.name}: read necesita output object`)
    else schema(x.output, `${x.name}.output`, 1, false)
  } else if (x.output !== undefined) err(`${x.name}: write no lleva output`)
}

if (errores.length) {
  console.error(errores.join('\n'))
  process.exit(1)
}
console.log(`panel.json válido: ${a.actions.length} acciones (${[...nombres].join(', ')})`)
