// SDK falso de Deska para grabar el video (copia del arnés de pruebas de Pulso Consejo):
// storage en memoria (con semilla en /__mock/semilla.json), agent.action por window.__mock.call,
// embed.attach con un iframe y files.save sin efecto.
(function () {
  const tema = new URLSearchParams(location.search).get('tema') || 'dark'
  const oyentes = {}, esperando = {}
  let guardado = {}
  const semilla = fetch('/__mock/semilla.json').then((r) => r.json()).then((j) => { guardado = j }).catch(() => {})
  let seq = 0, manifest = null
  const lat = () => new Promise((r) => setTimeout(r, Math.random() * 15))
  const clonar = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)))
  function validar(v, s, ruta = '') {
    const e = []
    const t = s.type
    if (t === 'object') {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return [`${ruta}: no es objeto`]
      const props = s.properties || {}
      for (const k of Object.keys(v)) if (!(k in props)) e.push(`${ruta}.${k}: no declarada`)
      for (const r of s.required || []) if (!(r in v)) e.push(`${ruta}.${r}: falta`)
      for (const [k, x] of Object.entries(v)) if (props[k]) e.push(...validar(x, props[k], `${ruta}.${k}`))
    } else if (t === 'array') {
      if (!Array.isArray(v)) return [`${ruta}: no es lista`]
      if (v.length > s.maxItems) e.push(`${ruta}: más de ${s.maxItems}`)
      v.forEach((x, i) => e.push(...validar(x, s.items, `${ruta}[${i}]`)))
    } else if (t === 'string') {
      if (typeof v !== 'string') return [`${ruta}: no es texto`]
      if (v.length > s.maxLength) e.push(`${ruta}: largo`)
      if (s.enum && !s.enum.includes(v)) e.push(`${ruta}: fuera de enum (${v})`)
    } else if (t === 'number' || t === 'integer') {
      if (typeof v !== 'number' || (t === 'integer' && !Number.isInteger(v))) return [`${ruta}: no es ${t}`]
      if (s.minimum != null && v < s.minimum) e.push(`${ruta}: < min`)
      if (s.maximum != null && v > s.maximum) e.push(`${ruta}: > max`)
    } else if (t === 'boolean' && typeof v !== 'boolean') e.push(`${ruta}: no es booleano`)
    return e
  }
  const emit = (n, p) => (oyentes[n] || []).forEach((f) => f(p))
  window.__mock = {
    errores: [], log: [],
    async call(action, input = {}) {
      if (!manifest) manifest = await (await fetch('/panel.json')).json()
      const def = manifest.agent.actions.find((a) => a.name === action)
      const ei = validar(input, def.input, action + '.input')
      if (ei.length) return { rechazadaPorDeska: ei }
      const callId = 'c' + ++seq
      const t0 = performance.now()
      const p = new Promise((res) => (esperando[callId] = { res, def, t0 }))
      emit('agent.action', { callId, action, input: clonar(input) })
      return p
    },
  }
  window.deska = {
    visible: true,
    theme: { mode: tema },
    async ready() {
      await semilla
      const tokens = await (await fetch('/__mock/themes.json')).json()
      for (const [k, v] of Object.entries(tokens[tema])) document.documentElement.style.setProperty(k, v)
      document.documentElement.style.setProperty('color-scheme', tema)
      return { panel: { name: 'Pulso Consejo' }, locale: 'es-PE', agent: { tasks: 1 } }
    },
    on(n, f) { (oyentes[n] ||= []).push(f) },
    storage: {
      async get(k) { await lat(); return clonar(guardado[k] ?? null) },
      async set(k, v) { await lat(); guardado[k] = clonar(v); return true },
      async remove(k) { delete guardado[k]; return true },
      async keys() { return Object.keys(guardado) },
    },
    agent: {
      async respond(callId, result) {
        const w = esperando[callId]
        if (!w) throw Object.assign(new Error('invalid_args'), { code: 'invalid_args' })
        delete esperando[callId]
        const ms = performance.now() - w.t0
        let err = []
        if (w.def.kind === 'read') err = validar(result, w.def.output, w.def.name + '.output')
        else for (const k of Object.keys(result)) if (!['ok', 'revision', 'error'].includes(k)) err.push(`${w.def.name}: clave ${k} en escritura`)
        if (ms > 30000) err.push(`${w.def.name}: más de 30 s`)
        if (err.length) window.__mock.errores.push(...err)
        window.__mock.log.push({ action: w.def.name, ms: Math.round(ms) })
        w.res(result)
        return true
      },
    },
    embed: {
      async attach(slot, url) {
        const f = document.createElement('iframe')
        f.src = url
        f.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;display:block;border-radius:inherit'
        if (getComputedStyle(slot).position === 'static') slot.style.position = 'relative'
        slot.replaceChildren(f)
        return { remove: () => f.remove() }
      },
    },
    files: { async save() { return true } },
    clipboard: { async write() { throw Object.assign(new Error('permission_denied'), { code: 'permission_denied' }) } },
  }
})()
