@AGENTS.md

# Pulso — reglas del repo

Fuente de verdad: `Pulso — Documento de contexto para desarrollar.md`.

- Pulso no es un chat: nunca agregar una caja de conversación.
- Todo texto visible en español peruano simple, sin palabras técnicas ("Elo" se muestra como "puntaje").
- Toda salida de modelo pasa por un esquema Zod (`lib/llm.ts` → `llmJson`).
- Precio y nombre del negocio nunca salen de un modelo: se pintan desde `Pelea.negocio`.
- Cada paso de un agente emite un evento visible (`lib/events.ts` → `emit`).
- La interfaz se dibuja solo a partir de los eventos de la pelea.
- Diseñar primero para celular y probar en 390 px de ancho.
- Commits pequeños y frecuentes.
