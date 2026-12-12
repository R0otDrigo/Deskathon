# Pulso

> Tómale el pulso a tu campaña antes de lanzarla.

**Pulso** le entrega a un negocio pequeño su campaña ganadora, lista para publicar e imprimir. La dueña manda una foto de su producto y una nota de voz (o 3 datos). Una Investigadora busca datos reales de su barrio y su competencia; con ellos se arma un jurado de compradores sintéticos. Tres Creativos proponen seis campañas, el jurado las enfrenta de dos en dos citando evidencia, un puntaje elimina a las débiles, un Refinador mejora a las finalistas, un Diseñador arma las piezas y una Revisora rechaza cualquier pieza con errores. Resultado: post, historia, banner, volante en PDF, textos y el reporte de por qué ganó.

Pulso **no es un chat**: no hay caja de conversación. Subes una foto, miras la pelea y descargas.

## Qué recibe la persona

| Pieza | Formato |
| --- | --- |
| Post cuadrado | PNG 1080 × 1080 |
| Historia vertical | PNG 1080 × 1920 |
| Banner horizontal | PNG 1200 × 628 |
| Volante | PDF A5 |
| Textos | TXT (copy, mensaje de WhatsApp, hashtags) |
| Reporte | PDF de 1 página |

Todo en un `.zip`, más una página de resultado con link para compartir por WhatsApp.

## Los agentes

```mermaid
flowchart TD
  P[Pedido: foto + 3 datos o nota de voz] --> O{{Orquestador}}
  O --> I[Investigadora<br/>búsqueda web]
  I --> C[Casting<br/>4-6 jurados con evidencia]
  C --> K1[Creativo Oferta] & K2[Creativo Barrio] & K3[Creativo Humor]
  K1 & K2 & K3 --> R1[Ronda 1: duelos del jurado<br/>puntaje Elo, se eliminan 3]
  R1 --> RF[Refinador<br/>mejora las 3 finalistas]
  RF --> R3[Final: duelos<br/>ganadora + alternativa]
  R3 --> D[Diseñador<br/>plantillas → PNG / PDF]
  D --> RV{Revisora<br/>visión + chequeos}
  RV -- rechaza con motivo --> D
  RV -- aprueba --> RP[Reportero]
  RP --> E[Entrega: zip + resultado]
```

| Agente | Herramientas | Qué decide |
| --- | --- | --- |
| Orquestador | Máquina de estados (código) | Cuándo pasar de fase, qué reintentar |
| Investigadora | Búsqueda web (Tavily) + modelo | Qué datos del barrio sirven al jurado |
| Casting | Modelo | Qué compradores representan al cliente |
| Creativos ×3 | Modelo (estilos fijos) | El ángulo de cada campaña |
| Jurado | Modelo | Qué campaña gana cada duelo, con razón y evidencia |
| Refinador | Modelo | Qué cambiar y qué conservar |
| Diseñador | Satori + resvg + pdf-lib | Qué plantilla y colores |
| Revisora | Modelo con visión + chequeos medibles | Aprueba o rechaza y devuelve al Diseñador |
| Reportero | Modelo | Por qué ganó y cuándo publicar |

Reglas: toda salida de modelo se valida con Zod; **el precio y el nombre del negocio nunca salen de un modelo** (se pintan desde los datos del dueño); cada paso de cada agente emite un evento que el Cuarto de Guerra muestra en vivo (Server-Sent Events).

### Tres planes, un motor

- **Negocio:** 5 compradores con nombre, duelos con Elo.
- **Empresa:** logo y colores propios, 8 compradores repartidos por segmento, ganadora por segmento.
- **Agencia (enjambre):** 200 perfiles sintéticos generados desde arquetipos, evaluados en grupos de 20, mapa de calor por segmento.

## Cómo correrlo

Requisitos: Node.js 22+.

```bash
npm install
cp .env.example .env.local   # completa las claves (o deja LLM_PROVIDER=demo)
npm run dev                  # http://localhost:3000
```

Sin claves, Pulso corre en **modo demo**: los agentes responden con contenido generado en código y la Investigadora avisa que no tiene búsqueda web. Sirve para probar el flujo completo.

### Variables de entorno

| Variable | Para qué |
| --- | --- |
| `LLM_PROVIDER` | `openllm`, `deepseek`, `gemini` o `demo`. Si queda vacío se usa el primer proveedor con clave |
| `OPENLLM_API_KEY`, `OPENLLM_MODEL` | Gateway compatible con OpenAI (`https://www.openllm.sh/v1`). Modelo por defecto: `ultra` |
| `OPENLLM_VISION_MODEL`, `OPENLLM_BASE_URL` | Opcionales: modelo que analiza fotos y URL base del gateway |
| `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL` | Respaldo automático |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Respaldo automático |
| `TAVILY_API_KEY` | Búsqueda web de la Investigadora |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis (necesario en Vercel para guardar peleas). Vacío = archivos en `.data/` |
| `NEXT_PUBLIC_APP_URL` | URL pública, para los links de WhatsApp |

### Desplegar en Render

1. Crea un **Web Service** con este repo (rama `main`), runtime **Node** y root directory vacío.
2. Build Command: `npm ci && npm run build`. Start Command: `npm start`.
3. Variables: `LLM_PROVIDER=openllm`, `OPENLLM_API_KEY`, `OPENLLM_MODEL=ultra`, `NEXT_PUBLIC_APP_URL` con la URL del servicio y, si quieres conservar las peleas, `KV_REST_API_URL` y `KV_REST_API_TOKEN` (Redis REST de Upstash; sin esto los datos viven en `.data/`, que en Render se pierde al redesplegar).
4. Después del primer despliegue, actualiza `NEXT_PUBLIC_APP_URL` con la URL real y vuelve a desplegar.

### Desplegar en Vercel

1. Importa el repo en Vercel.
2. Agrega Upstash Redis desde el Marketplace (crea `KV_REST_API_URL` y `KV_REST_API_TOKEN`). Es obligatorio: en Vercel el disco no se guarda ni se comparte entre funciones, así que sin Redis la pelea no se puede crear ni seguir en vivo.
3. Agrega las claves de modelo y Tavily, y `NEXT_PUBLIC_APP_URL`.

## Estructura

```
app/                      pantallas (Pedido, Cuarto de Guerra, Resultado) y rutas API
lib/agents/               un archivo por agente
lib/tournament/           duelos y Elo
lib/render/               plantillas Satori, PNG, PDF, zip
lib/orquestador.ts        máquina de estados de la pelea
lib/llm.ts                cliente de modelo (OpenLLM / DeepSeek / Gemini) con reintentos y Zod
lib/store.ts, events.ts   pelea + eventos (archivo local o Upstash)
deska-panels/pulso/       panel de Deska: simulación y Cuarto de Guerra embebido
deska-panels/pulso-consejo/ panel de Deska: consejo de agentes con acciones
```

## Integración con Deska

Pulso se integra con [Deska](https://deska.dev) como **dos community panels**, en `deska-panels/`. Son dos porque un panel con permiso `agent` no puede declarar `network` ni `embeds`, y los paneles no comparten datos.

| Panel | Carpeta | Qué hace | Permisos y por qué |
| --- | --- | --- | --- |
| **Pulso** | `deska-panels/pulso/` | Lanza una simulación (foto, rubro, producto, precio, distrito, objetivo), muestra el Cuarto de Guerra embebido y guarda las simulaciones recientes, con abrir y descargar la entrega | `network` para llamar a la API de Pulso y `embeds` para mostrar el Cuarto de Guerra (`/pelea/<id>?embed=1`). Si el embed falla, consulta `/api/peleas/<id>/eventos` cada 2 s y dibuja la línea de tiempo y el ranking |
| **Pulso Consejo** | `deska-panels/pulso-consejo/` | Un consejo de roles evalúa de 2 a 6 opciones de cualquier decisión con su skill (rúbrica con pesos), calcula el ranking por rol y general, detecta desacuerdos y guarda el acuerdo final | `agent`, para que los agentes de Deska usen sus 8 acciones. Sin red: decide solo con las skills |

### Cómo instalarlos

1. Necesitas Deska 1.26.0 o superior.
2. En Deska: **Marketplace › Yours › My panels › Create a panel › Load a folder**, y elige `deska-panels/pulso` o `deska-panels/pulso-consejo`.
3. Para el panel **Pulso**, despliega la app primero y pon su host (sin `https://`) en `deska-panels/pulso/panel.json` (`network` y `embeds`) y en `const HOST` de `deska-panels/pulso/app.js`. El valor actual, `pulso-deskathon.vercel.app`, es provisional.

No usan rooms. La API ya responde CORS (`Access-Control-Allow-Origin: *`, GET/POST/OPTIONS) en `/api/peleas/*`.

### Acciones de Pulso Consejo

Las escrituras responden `{ "ok": true, "revision": "r12" }` o `{ "ok": false, "error": "invalid" | "conflict" | "not_found" | "failed" }`.

| Acción | Tipo | Ejemplo de `input` |
| --- | --- | --- |
| `crear_decision` | write | `{"pregunta":"¿Qué diseño usamos para el checkout?","contexto":"Tienda online en Lima","opciones":[{"id":"A","titulo":"Una sola página","descripcion":"Todo en una pantalla"},{"id":"B","titulo":"Pasos con barra de avance"},{"id":"C","titulo":"Pago exprés con billetera"}],"roles":["usuario-nuevo","frontend","backend"]}` |
| `leer_roles` | read | `{}` |
| `leer_siguiente_evaluacion` | read | `{"rol":"frontend"}` |
| `evaluar` | write | `{"evaluacionId":"e2","rol":"frontend","puntajes":{"a":{"accesibilidad":4,"rendimiento":3,"consistencia_visual":4,"mantenibilidad":3},"b":{"accesibilidad":5,"rendimiento":4,"consistencia_visual":5,"mantenibilidad":4}},"ganador":"b","razon":"Mejor accesibilidad y consistencia visual"}` |
| `leer_desacuerdo` | read | `{}` |
| `proponer_acuerdo` | write | `{"opcionElegida":"B","condiciones":["Mostrar el monto que falta en soles","Probar con lector de pantalla"],"rolesQueCeden":["backend"],"justificacion":"Gana en claridad; backend cede si la meta se calcula en el servidor."}` |
| `leer_resultado` | read | `{}` |
| `reiniciar` | write | `{}` |

`crear_decision` arma una cola con cada par de opciones × cada rol. Si no se indican roles, usa usuario-nuevo, frontend, backend, ux-diseno y producto. El puntaje de una opción en un duelo es Σ peso × nota (1–5) llevado a 0–100. El de un rol es el promedio de sus duelos, el general es el promedio entre roles, y el Elo (inicio 1000, K = 32) se calcula en JS. Hay desacuerdo si ninguna opción es la favorita de la mayoría de roles o si las dos primeras están a menos de 5 puntos.

### Roles y skills

| Rol | Criterios (peso) |
| --- | --- |
| 🌱 usuario-nuevo | claridad al primer uso (0.4), pasos para lograrlo (0.3), confianza (0.3) |
| ⚡ usuario-experto | rapidez (0.4), control y atajos (0.3), consistencia (0.3) |
| 🧩 frontend | accesibilidad (0.3), rendimiento percibido (0.25), consistencia visual (0.25), mantenibilidad del código (0.2) |
| 🗄️ backend | simplicidad (0.3), escalabilidad (0.25), confiabilidad ante fallos (0.25), costo de operación (0.2) |
| 🎨 ux-diseno | jerarquía visual (0.3), fricción (0.3), estados y errores (0.2), estética (0.2) |
| 📣 marketing | claridad del mensaje (0.35), diferenciación (0.35), probabilidad de conversión (0.3) |
| 🧭 producto | impacto en el usuario (0.4), esfuerzo para construirlo (0.3), riesgo (0.3) |
| 🛡️ seguridad | superficie de ataque (0.4), manejo de datos (0.35), facilidad de auditar (0.25) |

Cada rol trae además 2 o 3 preguntas guía (`deska-panels/pulso-consejo/skills.js`).

### Prompt para los agentes

> Usa Pulso Consejo: toma el rol `<rol>`, lee la siguiente evaluación, aplica la skill del rol, evalúa y repite hasta que no queden. Al final, revisa si hay desacuerdo y propone un acuerdo.

Para trabajar en paralelo, lanza una tarea de Deska por rol (por ejemplo frontend, backend y usuario-nuevo). El panel también trae **Cargar ejemplo** y **Simular** para probarlo sin agentes.

### Pruebas

```bash
node --test deska-panels/pulso-consejo/test/          # lógica del consejo (12 pruebas)
node deska-panels/pulso-consejo/test/validar-panel.mjs # panel.json contra las reglas de Deska
```
