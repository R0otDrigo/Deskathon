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
| `LLM_PROVIDER` | `deepseek` (por defecto), `gemini` o `demo` |
| `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL` | Modelo principal (texto e imagen) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Respaldo automático si el principal falla |
| `TAVILY_API_KEY` | Búsqueda web de la Investigadora |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis (necesario en Vercel para guardar peleas). Vacío = archivos en `.data/` |
| `NEXT_PUBLIC_APP_URL` | URL pública, para los links de WhatsApp |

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
lib/llm.ts                cliente de modelo (DeepSeek / Gemini) con reintentos y Zod
lib/store.ts, events.ts   pelea + eventos (archivo local o Upstash)
deska-panel/              panel opcional para Deska
```
