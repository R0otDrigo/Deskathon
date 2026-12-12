// Skills del consejo: cada rol juzga con una rúbrica (criterios con peso que suman 1)
// y 2–3 preguntas guía. Los ids de criterio son únicos entre todos los roles porque
// panel.json los declara juntos en el input de la acción "evaluar".

export const SKILLS = {
  'usuario-nuevo': {
    nombre: 'Usuario nuevo', icono: '🌱',
    criterios: [
      { id: 'claridad', nombre: 'Claridad al primer uso', peso: 0.4 },
      { id: 'pasos', nombre: 'Pasos para lograrlo', peso: 0.3 },
      { id: 'confianza', nombre: 'Confianza', peso: 0.3 },
    ],
    preguntas: [
      '¿Lo entiendo sin que nadie me explique?',
      '¿Cuántos pasos me toma terminar?',
      '¿Me siento seguro de dejar mis datos aquí?',
    ],
  },
  'usuario-experto': {
    nombre: 'Usuario experto', icono: '⚡',
    criterios: [
      { id: 'rapidez', nombre: 'Rapidez', peso: 0.4 },
      { id: 'control', nombre: 'Control y atajos', peso: 0.3 },
      { id: 'consistencia', nombre: 'Consistencia', peso: 0.3 },
    ],
    preguntas: [
      '¿Puedo hacerlo rápido la décima vez?',
      '¿Tengo atajos y control sobre cada paso?',
    ],
  },
  frontend: {
    nombre: 'Frontend', icono: '🧩',
    criterios: [
      { id: 'accesibilidad', nombre: 'Accesibilidad', peso: 0.3 },
      { id: 'rendimiento', nombre: 'Rendimiento percibido', peso: 0.25 },
      { id: 'consistencia_visual', nombre: 'Consistencia visual', peso: 0.25 },
      { id: 'mantenibilidad', nombre: 'Mantenibilidad del código', peso: 0.2 },
    ],
    preguntas: [
      '¿Se puede usar con teclado y lector de pantalla?',
      '¿Se siente rápido en un celular común?',
      '¿Será fácil de mantener en seis meses?',
    ],
  },
  backend: {
    nombre: 'Backend', icono: '🗄️',
    criterios: [
      { id: 'simplicidad', nombre: 'Simplicidad', peso: 0.3 },
      { id: 'escalabilidad', nombre: 'Escalabilidad', peso: 0.25 },
      { id: 'confiabilidad', nombre: 'Confiabilidad ante fallos', peso: 0.25 },
      { id: 'costo_operacion', nombre: 'Costo de operación', peso: 0.2 },
    ],
    preguntas: [
      '¿Qué pasa si un servicio externo se cae a mitad del proceso?',
      '¿Aguanta diez veces más gente sin rehacerlo?',
      '¿Cuánto cuesta tenerlo funcionando cada mes?',
    ],
  },
  'ux-diseno': {
    nombre: 'UX y diseño', icono: '🎨',
    criterios: [
      { id: 'jerarquia', nombre: 'Jerarquía visual', peso: 0.3 },
      { id: 'friccion', nombre: 'Fricción', peso: 0.3 },
      { id: 'estados_errores', nombre: 'Estados y errores', peso: 0.2 },
      { id: 'estetica', nombre: 'Estética', peso: 0.2 },
    ],
    preguntas: [
      '¿Se ve primero lo más importante?',
      '¿Dónde se puede trabar la persona?',
      '¿Qué ve cuando algo sale mal?',
    ],
  },
  marketing: {
    nombre: 'Marketing', icono: '📣',
    criterios: [
      { id: 'claridad_mensaje', nombre: 'Claridad del mensaje', peso: 0.35 },
      { id: 'diferenciacion', nombre: 'Diferenciación', peso: 0.35 },
      { id: 'conversion', nombre: 'Probabilidad de conversión', peso: 0.3 },
    ],
    preguntas: [
      '¿Se entiende la propuesta en cinco segundos?',
      '¿Nos distingue de la competencia?',
    ],
  },
  producto: {
    nombre: 'Producto', icono: '🧭',
    criterios: [
      { id: 'impacto', nombre: 'Impacto en el usuario', peso: 0.4 },
      { id: 'esfuerzo', nombre: 'Esfuerzo para construirlo', peso: 0.3 },
      { id: 'riesgo', nombre: 'Riesgo', peso: 0.3 },
    ],
    preguntas: [
      '¿Cuánto mejora la vida del usuario?',
      '¿Cuánto nos cuesta construirlo? (5 = poco esfuerzo)',
      '¿Qué tan probable es que salga mal? (5 = poco riesgo)',
    ],
  },
  seguridad: {
    nombre: 'Seguridad', icono: '🛡️',
    criterios: [
      { id: 'superficie_ataque', nombre: 'Superficie de ataque', peso: 0.4 },
      { id: 'manejo_datos', nombre: 'Manejo de datos', peso: 0.35 },
      { id: 'auditable', nombre: 'Facilidad de auditar', peso: 0.25 },
    ],
    preguntas: [
      '¿Cuántas puertas nuevas le abre a un atacante? (5 = pocas)',
      '¿Guarda o mueve datos sensibles que no necesita?',
    ],
  },
}

export const ROLES_POR_DEFECTO = ['usuario-nuevo', 'frontend', 'backend', 'ux-diseno', 'producto']
