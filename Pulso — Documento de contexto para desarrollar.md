# Pulso — Documento de contexto para desarrollar

Dec 11, 2026 · @REP

## Qué es Pulso

Pulso convierte la foto de un producto y una nota de voz en una campaña ganadora lista para publicar e imprimir. Varios agentes crean campañas, las hacen pelear frente a un jurado de compradores basado en datos reales del barrio y entregan solo la ganadora.

**Frase del producto:** "Tómale el pulso a tu campaña antes de lanzarla."

**Cómo cumple la temática "Agentes para todos":**

- **Persona común:** la dueña de una juguería que no sabe de marketing ni de diseño.
- **Pide algo:** "quiero más clientes en la mañana".
- **Recibe el trabajo terminado:** piezas gráficas, textos y un volante para imprimir. No recibe consejos ni un chat.
- **Varios agentes coordinados:** usan herramientas (búsqueda web, visión, render de imágenes) y toman decisiones (votan, eliminan, rechazan, corrigen).

**Por qué no es "otro chat":** un chat te da un texto y te deja el trabajo a ti. Pulso investiga, crea varias opciones, las pone a prueba, corrige sus propios errores y te entrega archivos terminados.

## Usuarios y cómo lo usan

Pulso es para negocios pequeños que venden por redes, WhatsApp o en su local y publican "a ojo", sin dinero para una agencia.

**Usuarios de referencia (para el diseño y el video):**

- **Rosa, 48 años, juguería en Comas.** Usa WhatsApp y Facebook. Publica fotos sin texto. Quiere vender más en la mañana.
- **Diego, 26 años, vende zapatillas por Instagram.** Sus posts se ven todos iguales y no sabe qué mensaje funciona.

**Del puesto de mercado a la empresa formal.** El mismo motor sirve para negocios más grandes con un "modo empresa": la marca sube su logo, sus colores y los segmentos de cliente que quiere probar, el jurado crece a 8 perfiles y, para agencias, a un enjambre de cientos y el reporte sale listo para presentar a un gerente o a un cliente.

- **Valeria, 34 años, cafetería con 3 locales.** Tiene presupuesto de marketing y quiere saber qué campaña de temporada funciona antes de pagar publicidad.
- **Andrea, agencia de marketing.** Quiere llegar a la reunión con su cliente con la campaña ya probada y el porqué de la elección.

**El recorrido de la persona:**

1. Abre el link. No hay cuenta ni registro.
2. Toma o sube una foto de su producto.
3. Graba una nota de voz o escribe 3 datos: qué vende y a cuánto, en qué distrito, y qué quiere lograr.
4. Mira el Cuarto de Guerra en vivo, de 1 a 3 minutos: el investigador busca datos, los creativos proponen, el jurado vota y discute, se eliminan campañas y el revisor rechaza y corrige piezas.
5. Recibe su resultado: las piezas en maquetas de celular, los botones *Descargar todo*, *Compartir por WhatsApp* e *Imprimir volante*, y el reporte de por qué ganó.

## Lo que recibe la persona

Cada pelea termina en un paquete listo para usar: un .zip y una página de resultado con link para compartir.

| Pieza | Formato | Para qué sirve |
| --- | --- | --- |
| Post cuadrado | PNG 1080 × 1080 | Facebook e Instagram |
| Historia vertical | PNG 1080 × 1920 | Historias de Instagram y estado de WhatsApp |
| Banner horizontal | PNG 1200 × 628 | Portada, Marketplace o anuncio |
| Volante | PDF A5 | Imprimir y pegar en la vitrina o repartir |
| Textos | TXT | Copy del post, mensaje para difundir por WhatsApp y hashtags |
| Reporte | PDF de 1 página | Campaña ganadora, puntaje, qué dijo cada jurado, por qué perdieron las otras y una recomendación de cuándo publicar |

Si sobra tiempo: un botón para publicar o programar la ganadora en una página de Facebook de prueba.

## Los agentes

Ocho roles se pasan el trabajo en orden. Cada uno usa herramientas y toma al menos una decisión que se ve en pantalla.

| Agente | Qué hace | Herramientas | Qué decide |
| --- | --- | --- | --- |
| Orquestador | Recibe el pedido, reparte el trabajo y controla las fases del torneo | Máquina de estados | Cuándo pasar de fase y qué reintentar |
| Investigador | Busca precios y publicaciones de la competencia en el distrito, reseñas, lenguaje local y horarios | API de búsqueda web | Qué datos son relevantes para el jurado |
| Casting | Crea de 4 a 6 compradores sintéticos basados en la investigación, cada uno con su evidencia citada | LLM | Qué perfiles representan de verdad al cliente |
| Creativos (×3) | Cada uno tiene un estilo fijo (Oferta directa, Emocional o de barrio, Humor o tendencia) y propone 2 campañas con concepto, titular, copy y dirección visual | LLM | El ángulo de su campaña |
| Jurado (×4 a 6) | Compara campañas de dos en dos y vota con una razón ligada a su perfil y su evidencia | LLM | Qué campaña gana cada duelo |
| Refinador | Mejora las 3 campañas sobrevivientes con las críticas del jurado | LLM | Qué cambiar y qué conservar |
| Diseñador | Recorta el fondo de la foto y arma las piezas con plantillas | Quitar fondo + render de imagen + PDF | Qué plantilla y qué colores encajan |
| Revisor | Mira cada pieza terminada y verifica que el texto se lea, que no haya faltas, que el precio sea correcto y que el producto se vea | LLM con visión | Aprueba o rechaza y la devuelve al Diseñador |

&#91;embedded content: flujo de agentes · 10 pasos, 1 vuelta de corrección\]

El trabajo baja en zigzag del pedido a la entrega; si una pieza tiene errores, el Revisor la devuelve al Diseñador antes de entregar.

**Regla de oro:** el precio y el nombre del negocio se escriben en las piezas desde los datos del dueño, nunca desde el texto que genera un modelo.

## Cómo funciona el torneo

Seis campañas entran, tres sobreviven a la primera ronda, se refinan y una gana la final por puntaje Elo.

1. **Ronda 1, clasificación.** Entran 6 campañas (3 creativos × 2). Cada jurado compara pares y elige una, con su razón. Cada voto actualiza el Elo; todas parten de 1000. Las 3 peores quedan eliminadas.
2. **Ronda 2, refinamiento.** El Refinador mejora las 3 sobrevivientes usando las críticas recibidas.
3. **Ronda 3, final.** Nuevos duelos de a dos. La de mayor Elo gana; la segunda queda como alternativa en el reporte.

**Reglas del torneo:**

- Cada voto debe citar la evidencia del perfil del jurado (por ejemplo: "en las reseñas de la competencia se quejan de la demora"). Sin evidencia, el voto no cuenta.
- Los votos salen en formato estructurado (ganador, perdedor, razón y evidencia) para poder mostrarlos y calcular el Elo en código.
- Las comparaciones de cada ronda corren en paralelo para que la pelea completa dure menos de 3 minutos.

**Por qué Elo:** compara de dos en dos, como decide una persona entre dos opciones, y el ranking resultante es fácil de mostrar en pantalla. En la interfaz se llama "puntaje".

### Tres escalas de jurado

El motor es el mismo; lo que cambia es el tamaño del jurado y el tipo de decisión.

| Plan | Jurado | Cómo vota | Qué recibe |
| --- | --- | --- | --- |
| Negocio (juguería, bodega) | 4 a 6 compradores con nombre | Duelos de a dos con razón y evidencia | La campaña ganadora y por qué ganó |
| Empresa (cafetería, cadena) | 8 compradores con su marca y segmentos | Igual, separado por segmento | Ganadora por segmento y reporte para el gerente |
| Agencia, modo enjambre | Cientos de compradores sintéticos repartidos según los segmentos del cliente | Cada llamada al modelo evalúa un grupo de 20 perfiles; los votos se suman | Mapa de calor de qué segmento prefiere qué campaña, riesgos detectados y recomendación |

**Cómo presentarlo:** el enjambre es una prueba previa, como un focus group rápido y barato, no una predicción de ventas. Para la demo, el enjambre se limita a unos 200 perfiles para que tarde poco y cueste centavos.

## Pantallas

Tres pantallas, pensadas primero para celular.

1. **Pedido.** Botón grande de foto, botón de nota de voz y 3 campos opcionales (qué vende y a cuánto, distrito, objetivo). Nada más.
2. **Cuarto de Guerra.** A la izquierda, la línea de tiempo de agentes ("Investigador: encontré 4 juguerías en Comas, precio promedio S/ 6"). Al centro, las tarjetas de campañas con su puntaje subiendo o bajando y las eliminadas tachadas. A la derecha, los jurados con sus comentarios en burbujas. En celular, las tres columnas se apilan como pestañas.
3. **Resultado.** Las piezas en maquetas de celular, los botones de descargar, compartir por WhatsApp e imprimir, y el reporte de por qué ganó.

**Principios de diseño:**

- Español peruano simple, letras grandes y botones grandes.
- Ninguna palabra técnica en pantalla: "Elo" se muestra como "puntaje" y "agente" puede mostrarse con nombres como "La Investigadora" o "El Jurado".
- Cada pelea tiene su link para volver a verla o compartirla.

## Arquitectura general

Una sola aplicación web, desplegada en Vercel, con la interfaz y el backend de agentes en el mismo proyecto.

| Pieza | Propuesta | Notas |
| --- | --- | --- |
| Aplicación | Next.js con TypeScript | Interfaz y rutas del backend juntas |
| Modelos | DeepSeek (deepseek-flash) como principal; Gemini (Google AI Studio) de respaldo | Ambos leen imágenes (foto del producto y Revisor). Claude Pro sirve para programar, no da clave de API para la app |
| Nota de voz | Servicio de voz a texto | Plan B: que la persona escriba los 3 datos |
| Búsqueda | API de búsqueda web | Para el Investigador |
| Recorte de fondo | Librería o API de recorte | Para que el producto quede limpio en las piezas |
| Render | Plantillas en HTML/JSX convertidas a imagen; volante a PDF | Entre 3 y 4 plantillas muy bien hechas |
| Tiempo real | Streaming de eventos del backend a la pantalla | Cada paso de cada agente es un evento |
| Estado | Base de datos ligera (por ejemplo, Supabase o SQLite) | Cada pelea se guarda con todos sus eventos para reproducirla y compartirla |
| Empaquetado | Generador de .zip | Junta piezas, textos y reporte |

**Fuera del alcance:** login, pagos, P2P, app nativa y los 3 puntos de acciones de Deska.

## Pitch: las 6 preguntas

Pulso cobra una suscripción a negocios pequeños que hoy publican sin saber qué mensaje funciona.

1. **Problema (¿qué duele y a quién?).** Los negocios pequeños publican "a ojo". No saben qué mensaje le funciona a su cliente y no pueden pagar una agencia ni hacer pruebas.
2. **Cliente (¿quién paga?).** Negocios pequeños que venden por redes, WhatsApp o en su local: bodegas, juguerías, restaurantes, emprendedores de Instagram. Luego, empresas formales con presupuesto de marketing (cadenas, cafeterías, marcas locales) y agencias que quieren llegar con la campaña ya probada a su cliente.
3. **Solución (¿qué hace?).** Campañas que primero pelean frente a un jurado de compradores basado en datos reales del barrio. Solo llega la ganadora, lista para publicar e imprimir, con la explicación de por qué ganó.
4. **Dinero (¿cuánto y cómo?).** Suscripción de S/ 49 al mes por "una campaña ganadora por semana" (unos S/ 12 por campaña), más pago por campaña suelta. Plan Empresa (con logo, colores y segmentos propios) y plan Agencia (varias marcas y reporte para el cliente), con precios por validar. En el piloto hay que confirmar que el costo de modelos por campaña deja margen con ese precio.
5. **Equipo (¿por qué ustedes?).** Por completar: quién construye y qué negocios conocen que lo prueben.
6. **Pedido (¿dinero, contactos o clientes?).** 10 negocios para un piloto de un mes, comparando ventas o mensajes antes y después, y contactos con gremios o municipalidades que trabajen con MYPEs.

**Respuesta preparada para "¿y Canva o Meta?":** "Ellos te ayudan a hacer un post. Nosotros te decimos cuál va a funcionar con tu cliente, por qué, y te lo entregamos listo."

**Antecedente útil:** MiroFish, un proyecto chino de simulación con miles de agentes, mostró el interés por ensayar decisiones con agentes antes de actuar. Pulso lleva esa idea al negocio de barrio y la convierte en un entregable.

## Rúbrica del Deskathon

La versión base saca unos 87 de 100 puntos; con las mejoras de esta tabla, la meta es entre 97 y 100.

| Criterio | Puntos | Base | Mejora que lo sube | Meta |
| --- | --- | --- | --- | --- |
| Resultado de punta a punta | 30 | 27 | Entrega todo listo para usar: post, historia, banner, volante en PDF, textos y botón para compartir por WhatsApp | 30 |
| Los agentes hacen el trabajo | 25 | 23 | Revisor que rechaza y obliga a rehacer, Orquestador visible y línea de tiempo en vivo | 25 |
| Para el consumidor | 20 | 17 | Entrada con foto y nota de voz, sin cuenta; resultado en maquetas de celular | 20 |
| Originalidad | 15 | 11 | Jurado basado en datos reales del barrio, cada voto con evidencia, y reporte de por qué ganó | 14 a 15 |
| Video y descripción | 10 | 9 | Negocio real, la batalla en pantalla y 15 segundos de arquitectura | 10 |

Los puntajes son estimaciones del equipo, no del jurado. El criterio que más pesa es el de punta a punta: la demo debe funcionar en vivo, sin pasos manuales escondidos.

## Integración con Deska (opcional)

Solo se hace el panel de 7 puntos, y solo si a las 8:00 a. m. el producto y el flujo completo ya funcionan.

- **Panel "Pulso" (7 puntos):** un community panel en HTML, CSS y JS puros, con permiso de red hacia el backend desplegado. Muestra el Cuarto de Guerra y permite lanzar una pelea. Reutiliza lo ya construido; el estimado es de 1 a 2 horas.
- **Acciones para otros agentes (3 puntos): no se hacen.** Un panel con acciones no puede declarar red ni compartir datos con otro panel, así que tendría que ser un truco aparte.
- **Para el video:** se carga en local desde Build a panel › Load a folder, sin esperar la revisión de la tienda. No usar rooms, porque cada versión con rooms espera revisión.
- **Si se hace:** se muestra en el video y el README explica cómo instalarlo.

Guía oficial: [tu primer panel](https://deska.dev/docs/tutorial-first-panel).

## Entregas del Deskathon

La entrega cierra el sábado 12 de diciembre a las 12:00 p. m. de México, que es la 1:00 p. m. en Lima. Cuenta la última versión guardada antes del cierre.

- [ ] **Repositorio público** en GitHub, creado hoy, con commits durante el evento (no se vale código previo).
- [ ] **README:** qué es, cómo correrlo, variables de entorno, diagrama de agentes y, si aplica, cómo instalar el panel de Deska.
- [ ] **Video de hasta 2 minutos** en YouTube (no listado), Loom, Drive o Vimeo, que se vea sin cuenta.
- [ ] **Descripción:** qué problema resuelve, cómo se usa y cómo usan agentes de IA.
- [ ] **Enlace para probarlo** (opcional, pero suma): desplegado en Vercel.
- [ ] **Panel de Deska** (opcional): qué hace y cómo instalarlo.

**Borrador de descripción:**

> **Pulso** le entrega a un negocio pequeño su campaña ganadora, lista para publicar e imprimir. La dueña manda una foto de su producto y una nota de voz. Una Investigadora busca datos reales de su barrio y su competencia; con ellos se arma un jurado de compradores sintéticos. Tres Creativos proponen seis campañas, el jurado las enfrenta de dos en dos citando evidencia, un puntaje Elo elimina a las débiles, un Refinador mejora a las finalistas, un Diseñador arma las piezas y un Revisor rechaza cualquier pieza con errores. Resultado: post, historia, banner, volante en PDF, textos y el reporte de por qué ganó.

## Guion del video (2:00)

El video muestra un pedido real que termina en piezas listas, sin cortes que escondan pasos manuales.

| Tiempo | Escena |
| --- | --- |
| 0:00–0:10 | Problema: la dueña de la juguería del mercado publica "a ojo" y nadie le escribe. |
| 0:10–0:20 | Toma la foto del jugo y graba su nota de voz desde el celular. |
| 0:20–0:55 | El Cuarto de Guerra: la Investigadora encuentra la competencia, se presentan los jurados con su evidencia, las campañas pelean, el puntaje se mueve, se eliminan 3 y el Revisor rechaza una pieza y la corrige. |
| 0:55–1:12 | Resultado en su celular: piezas, reporte de por qué ganó, lo comparte por WhatsApp e imprime el volante. |
| 1:12–1:35 | Escala: la cafetería (o una agencia) usa el modo empresa con su logo, colores y segmentos; luego una agencia lanza el modo enjambre con 200 compradores sintéticos y aparece el mapa de calor por segmento. |
| 1:35–1:50 | Diagrama de los agentes en 15 segundos: quién hace qué y cómo se coordinan. |
| 1:50–2:00 | Cierre con el nombre y el lema, y "del puesto de mercado a la gran empresa". |

**Consejos de grabación:** usar un negocio real (un familiar o vecino), pantalla dividida entre el celular y el Cuarto de Guerra, y acelerar las esperas mostrando que se acelera.

## Plan por horas y roles

Hay unas 17 horas hasta el cierre (1:00 p. m. en Lima). El producto completo debe funcionar a las 5:00 a. m. para dormir y grabar con calma.

| Hora (Lima) | Qué se hace |
| --- | --- |
| 19:30–20:30 | Repo público, claves de APIs y una prueba rápida de cada servicio (modelo, búsqueda, recorte de fondo, render) |
| 20:30–00:00 | Pantalla de pedido + Investigador + Casting + Creativos. En paralelo: plantillas de diseño y render |
| 00:00–03:00 | Torneo con Elo + Refinador + Revisor + eventos en vivo |
| 03:00–05:00 | Cuarto de Guerra, pantalla de Resultado, .zip y PDF + 3 pruebas completas |
| 05:00–08:00 | Dormir |
| 08:00–10:00 | Corregir errores, desplegar, grabar con el negocio real y, solo si sobra tiempo, el panel de Deska |
| 10:00–11:30 | Editar el video, README y descripción, y subir la entrega |
| 11:30–13:00 | Margen de seguridad |

**Equipo de 4 personas.** Claude escribe el código; el equipo dirige, prueba, consigue las claves y graba.

- **Persona 1, producto y pruebas (líder):** decide qué entra y qué se corta, prueba cada versión en su celular y reporta fallas con capturas.
- **Persona 2, claves, GitHub y despliegue:** crea el repo público, consigue las claves de DeepSeek, Gemini y la búsqueda web, sube cada versión y despliega en Vercel.
- **Persona 3, negocio real y video:** consigue el permiso del negocio, coordina la grabación del sábado temprano, graba y edita el video.
- **Persona 4, pitch, diseño y textos:** revisa que las piezas se vean bien y suenen a español peruano, prepara fotos de prueba, y escribe el README y la descripción.

## Riesgos y planes B

El mayor riesgo es que las piezas se vean feas o que la demo falle al grabar; ambos tienen plan B.

| Riesgo | Plan B |
| --- | --- |
| Las piezas se ven feas | Pocas plantillas (3 o 4) muy bien hechas en vez de diseño libre; el Revisor vigila legibilidad y contraste |
| El torneo tarda más de 3 minutos | Llamadas en paralelo y menos duelos por ronda |
| La búsqueda trae poco del distrito | El Investigador baja a nivel ciudad o rubro y lo dice en el reporte, sin inventar datos |
| El modelo inventa precios o nombres | Precio y nombre se escriben desde los datos del dueño, en código |
| Falla la nota de voz | La persona escribe los 3 datos |
| Falla el recorte de fondo | Usar la foto completa con un marco en la plantilla |
| Falla todo el día de grabar | Tener una pelea completa guardada para reproducir; aun así, el video principal debe ser en vivo |

Riesgo propio del modo enjambre: tiempo y costo. Plan B: evaluar 20 perfiles por llamada, correr en paralelo con el modelo barato y bajar a 100 perfiles si tarda más de 2 minutos.

## Decisiones pendientes del equipo

Cuatro decisiones bloquean el arranque y hay que tomarlas antes de las 19:30.

- [x] ¿Cuántos somos y quién toma cada rol?

  Somos 4; los roles están en el plan por horas.
- [x] ¿Qué API de modelos usamos?

  DeepSeek (deepseek-flash, que ya acepta imágenes) para los agentes, con una clave de Gemini de Google AI Studio como respaldo. El nivel gratuito de Gemini tiene límites por minuto, así que conviene cargar unos pocos dólares a DeepSeek.
- [ ] ¿Qué negocio real sale en el video?

  Propuesta: una juguería o puesto de desayunos de mercado. Abre temprano el sábado, el producto es muy visual y encaja con "quiero más clientes en la mañana". Alternativas: la bodega del barrio o el emprendimiento de postres de un familiar.
- [x] ¿Qué nombre comercial usamos?

  Elegido: Pulso.

## Especificación para Claude Code

Esta parte es la instrucción técnica: Claude Code debe leer todo el documento y construir en el orden de abajo, dejando cada hito funcionando antes de pasar al siguiente.

**Regla principal:** Pulso no es un chat. No hay caja de conversación ni respuestas en texto libre. La persona sube una foto, da 3 datos y recibe archivos terminados; los agentes trabajan a la vista en el Cuarto de Guerra.

**Orden de construcción (hitos):**

1. **Esqueleto:** proyecto Next.js desplegable, las 3 rutas de pantalla vacías, variables de entorno y un cliente de modelo con reintentos.
2. **Pedido de punta a punta en crudo:** foto + datos → Investigador → Casting → Creativos, mostrando los eventos en una lista simple.
3. **Torneo:** duelos, Elo en código, eliminación, Refinador y final.
4. **Diseño y entrega:** recorte de fondo, plantillas, render a PNG y PDF, Revisor con rechazo y reintento, .zip y página de resultado.
5. **Cuarto de Guerra pulido:** la interfaz final de la sección de diseño, con animaciones.
6. **Modo Empresa:** logo, colores y segmentos; ganadora por segmento.
7. **Modo Agencia (enjambre):** 200 perfiles en grupos de 20 y mapa de calor.
8. **Extras si sobra tiempo:** nota de voz, publicar en Facebook y panel de Deska.

Si el tiempo se acaba, se corta desde abajo: los hitos 1 a 5 son el producto mínimo que gana los 30 puntos de punta a punta.

## Stack, estructura y variables de entorno

Todo vive en un solo proyecto Next.js (App Router) con TypeScript, desplegado en Vercel.

| Capa | Elección | Por qué |
| --- | --- | --- |
| Framework | Next.js (App Router) + TypeScript | Interfaz y API en un proyecto; despliegue directo en Vercel |
| Estilos | Tailwind CSS + componentes shadcn/ui | Rápido de construir y fácil de pulir |
| Animación | Framer Motion | Tarjetas que suben y bajan de puntaje, eliminaciones, entradas |
| Modelos | DeepSeek `deepseek-flash` (texto e imagen) con API compatible con OpenAI; Gemini de respaldo | Barato y con visión; un solo cliente con cambio de proveedor por variable |
| Validación | Zod | Todas las salidas de agentes se validan contra un esquema |
| Búsqueda web | Tavily | Para el Investigador |
| Recorte de fondo | `@imgly/background-removal` en el navegador (plan B: foto con marco) | Sin costo de API |
| Render | Satori + `@resvg/resvg-js` para PNG; `pdf-lib` para el volante y el reporte | Plantillas en JSX, resultado nítido |
| Empaquetado | JSZip | El .zip final |
| Tiempo real | Server-Sent Events desde una ruta de API | Simple y suficiente para un solo usuario por pelea |
| Estado | SQLite en desarrollo y Supabase (Postgres) en producción, o un almacenamiento KV | Guardar peleas y eventos para reproducir y compartir |
| Gráficos | Recharts o SVG propio | Mapa de calor del enjambre |

**Estructura de carpetas sugerida:**

```
/app
  /page.tsx                -> Pedido
  /pelea/[id]/page.tsx     -> Cuarto de Guerra
  /resultado/[id]/page.tsx -> Resultado
  /api/peleas/route.ts     -> crea una pelea
  /api/peleas/[id]/stream  -> SSE de eventos
  /api/peleas/[id]/zip     -> descarga
/lib
  /agents      -> un archivo por agente
  /tournament  -> duelos y Elo
  /render      -> plantillas y render
  /llm.ts      -> cliente de modelo con reintentos y JSON
  /events.ts   -> tipos y emisor de eventos
/components    -> UI
```

**Variables de entorno:** `DEEPSEEK_API_KEY`, `GEMINI_API_KEY`, `LLM_PROVIDER` (deepseek o gemini), `TAVILY_API_KEY`, `DATABASE_URL`, `NEXT_PUBLIC_APP_URL`. Nunca se suben al repo; el README trae un `.env.example`.

## Modelo de datos y eventos

Cada pelea es un registro con sus datos de entrada, su estado y una lista ordenada de eventos; la interfaz se dibuja solo a partir de esos eventos.

**Entidades principales:**

| Entidad | Campos clave |
| --- | --- |
| Pelea | id, plan (negocio, empresa, agencia), estado, creada, foto, datos del negocio (rubro, producto, precio, distrito, objetivo), marca (logo, colores) y segmentos |
| Investigación | competidores, precios encontrados, reseñas resumidas, lenguaje local, fuentes (URL) |
| Jurado | id, nombre, edad, distrito, perfil, qué valora, qué rechaza, evidencia (texto + URL), segmento |
| Campaña | id, creativo, estilo, concepto, titular, copy, llamado a la acción, dirección visual, puntaje Elo, estado (viva, eliminada, finalista, ganadora) |
| Voto | ronda, campaña A, campaña B, ganadora, jurado, razón, evidencia citada |
| Pieza | campaña, formato, archivo, estado de revisión, motivo de rechazo |
| Evento | id, pelea, hora, agente, tipo, mensaje para mostrar, datos |

**Tipos de evento** (cada uno con un mensaje corto en español para la línea de tiempo):

- `fase` (cambio de fase del Orquestador)
- `investigacion.hallazgo`
- `jurado.creado`
- `campana.creada`
- `voto`
- `elo.actualizado`
- `campana.eliminada`
- `campana.refinada`
- `pieza.renderizada`
- `revisor.aprobada` y `revisor.rechazada` (con motivo)
- `enjambre.progreso` (perfiles evaluados de 200)
- `entrega.lista`
- `error` (con reintento visible)

**Estados de la pelea:** creada → investigando → casting → creando → ronda 1 → refinando → final → diseñando → revisando → lista (o fallida, con el paso que falló).

## Contratos de los agentes

Cada agente es una función con entrada tipada, salida en JSON validada con Zod y un evento por cada paso; si la salida no valida, se reintenta hasta 2 veces y luego se emite `error`.

| Agente | Entrada | Salida | Reglas |
| --- | --- | --- | --- |
| Orquestador | Pelea | Avanza fases y llama a los demás | No llama a modelos; es código. Paraleliza lo que se pueda |
| Investigador | Rubro, producto, distrito, objetivo | Investigación con 3 a 8 hallazgos y sus URL | Solo hechos con fuente. Si no hay datos del distrito, sube a ciudad y lo marca |
| Casting | Investigación, plan, segmentos | 4 a 6 jurados (Negocio), 8 (Empresa) o arquetipos para el enjambre (Agencia) | Cada jurado cita al menos una evidencia de la investigación. Nombres y distritos peruanos realistas |
| Creativo (×3) | Datos del negocio, investigación, su estilo fijo | 2 campañas cada uno | Titular de máx. 8 palabras; copy de máx. 40; no inventa precios ni promociones que el dueño no dio |
| Jurado | Su perfil + campaña A + campaña B | Voto: ganadora, razón (máx. 25 palabras), evidencia citada | Debe elegir una. Habla en primera persona, como cliente |
| Elo | Votos | Puntajes nuevos | Código puro: inicio 1000, K = 32 |
| Refinador | Campaña + críticas recibidas | Campaña mejorada + lista de cambios | Conserva lo que el jurado elogió |
| Diseñador | Campaña ganadora, foto recortada, marca | 4 piezas (post, historia, banner, volante) | Elige entre 3 o 4 plantillas fijas; precio y nombre salen de los datos del dueño |
| Revisor | Imagen de la pieza + datos esperados | Aprobada o rechazada con motivo concreto | Rechaza texto ilegible, faltas, precio distinto o producto cortado; máximo 2 rondas de corrección |
| Reportero | Toda la pelea | Reporte de 1 página | Explica por qué ganó, por qué perdieron las otras y cuándo publicar |

**Guía para los prompts:**

- Español peruano natural, sin anglicismos innecesarios.
- Cada prompt termina pidiendo solo JSON con el esquema exacto.
- Temperatura alta para Creativos, baja para Jurado, Revisor e Investigador.
- Los tres estilos de Creativo deben producir campañas realmente distintas; si dos se parecen, el Orquestador pide otra.

## Planes dentro del producto

Los tres planes usan el mismo motor; la persona elige el suyo con un selector en la pantalla de Pedido y lo demás se adapta solo.

|  | Negocio | Empresa | Agencia (enjambre) |
| --- | --- | --- | --- |
| Para quién | Juguería, bodega, emprendedor | Cafetería, cadena, marca local | Agencia de marketing o área de marketing grande |
| Entrada extra | Ninguna | Logo, 2 o 3 colores de marca, hasta 3 segmentos | Lo de Empresa + brief del cliente y hasta 6 segmentos con su peso |
| Jurado | 4 a 6 compradores con nombre | 8 compradores repartidos por segmento | 200 perfiles generados desde arquetipos, evaluados en grupos de 20 |
| Torneo | Elo con duelos | Elo general y por segmento | Votos sumados por segmento, más Elo de las finalistas |
| Pantalla especial | Cuarto de Guerra | Cuarto de Guerra con filtro por segmento | Contador del enjambre ("143 de 200 opinaron") y mapa de calor en vivo |
| Entrega | Piezas + volante + reporte | Piezas con su marca + reporte para gerencia | Piezas + reporte para el cliente con mapa de calor y riesgos por segmento |

**Cómo funciona el enjambre:** el Casting crea entre 6 y 10 arquetipos por segmento. El código genera variaciones (edad, distrito, presupuesto, hábito de compra) hasta 200 perfiles. Cada llamada al modelo recibe 20 perfiles y las finalistas, y devuelve el voto de cada perfil con una razón corta. Los votos se suman por segmento para el mapa de calor.

## Diseño e interacción

La experiencia es "subo una foto, miro la pelea, descargo": tres pantallas, cero chat, cero formularios largos y nada técnico a la vista.

**Identidad visual de Pulso:**

- **Concepto:** un monitor de pulso. La línea de latido aparece en el logo, en las cargas y cuando una campaña sube de puntaje.
- **Color:** fondo claro cálido; un acento principal vivo (coral o rojo pulso) para acciones y la campaña líder; verde para aprobado y gris apagado para eliminado. En el Cuarto de Guerra, modo oscuro opcional para el efecto "sala de control".
- **Tipografía:** una sans geométrica con carácter para títulos (por ejemplo, Space Grotesk o Sora) y una sans muy legible para texto (Inter). Tamaños grandes: texto base de 16 px en celular.
- **Forma:** tarjetas con esquinas redondeadas, sombras suaves y mucho aire. Botones grandes, fáciles de tocar con el pulgar.

**Pantalla 1, Pedido:**

- Un solo paso visible a la vez: foto → datos → "Empezar la pelea".
- La foto se toma con la cámara del celular y se muestra recortada al instante (el usuario ve que "algo pasó").
- Datos con chips y ejemplos: rubro con chips ("Jugos", "Café", "Ropa"…), precio con teclado numérico, distrito con autocompletado, objetivo con 3 opciones ("Más clientes", "Lanzar producto", "Promoción").
- Selector de plan discreto arriba (Negocio por defecto).

**Pantalla 2, Cuarto de Guerra:**

- Barra superior con las fases como pasos (Investigar → Jurado → Crear → Pelear → Diseñar → Revisar) y la fase actual latiendo.
- **Escritorio:** tres columnas (línea de tiempo de agentes, tablero de campañas, jurado). **Celular:** pestañas con el tablero primero.
- Cada agente tiene avatar, nombre propio ("Invés, la Investigadora") y color; sus mensajes son cortos y concretos.
- Las tarjetas de campaña se reordenan con animación cuando cambia el puntaje; las eliminadas se apagan y bajan; la líder tiene borde de acento.
- Un duelo activo se muestra como "A vs B" con la burbuja del jurado que vota.
- El rechazo del Revisor se ve como un sello rojo sobre la pieza y luego la versión corregida.
- Siempre hay un indicador de progreso y un tiempo estimado; nunca una pantalla quieta.

**Pantalla 3, Resultado:**

- Arriba, la ganadora en maquetas de celular (post, historia) y el volante como hoja.
- Botón principal grande: "Descargar todo". Debajo: "Compartir por WhatsApp", "Imprimir volante", "Ver la pelea otra vez".
- El reporte en tarjetas cortas: por qué ganó, qué dijo cada jurado, cuándo publicar. En Agencia, el mapa de calor por segmento.

**Estados obligatorios:** carga con esqueletos animados, vacío, error con reintento en lenguaje humano ("No pudimos leer la foto, ¿probamos con otra?") y éxito.

**Accesibilidad:** contraste suficiente, botones de al menos 44 px, textos alternativos en las piezas y todo usable con una mano.

## Skills y herramientas para Claude Code

Antes de escribir código de interfaz, Claude Code debe cargar una skill de diseño; antes de dar algo por terminado, debe probarlo en un navegador.

| Skill o herramienta | Para qué | Cuándo usarla |
| --- | --- | --- |
| `frontend-design` (skill oficial de Anthropic) | Dirección visual con carácter, tipografía y composición que no parezcan plantilla | Antes de cada pantalla y de las plantillas de piezas |
| `webapp-testing` (skill oficial, usa Playwright) | Abrir la app, recorrer el flujo y tomar capturas | Al cerrar cada hito |
| `pdf` (skill oficial) | Volante A5 y reporte en PDF | En el hito de entrega |
| `theme-factory` (opcional) | Probar variantes de paleta y tipografía | Si el diseño se ve genérico |
| Playwright MCP (opcional) | Que Claude Code vea la app como usuario y la pruebe en tamaño celular | Pruebas del Cuarto de Guerra |
| shadcn/ui | Componentes accesibles listos para personalizar | Toda la interfaz |

Las skills oficiales están en el repositorio público anthropics/skills; hay que verificar el nombre exacto al instalarlas.

**Archivo CLAUDE.md del repo (resumen de reglas para Claude Code):**

- Pulso no es un chat: nunca agregar una caja de conversación.
- Todo texto visible en español peruano simple, sin palabras técnicas.
- Toda salida de modelo pasa por un esquema Zod.
- Precio y nombre del negocio nunca salen de un modelo.
- Cada paso de un agente emite un evento visible.
- Diseñar primero para celular y probar en 390 px de ancho.
- Hacer commits pequeños y frecuentes (el repo debe mostrar trabajo durante el evento).

## Criterios de aceptación y pruebas

Pulso está listo para grabar cuando todas estas casillas pasan en el celular de una persona del equipo, en la versión desplegada.

- [ ] Desde un celular, sin cuenta, se sube una foto y se llenan los datos en menos de 30 segundos.
- [ ] La pelea completa del plan Negocio termina en menos de 3 minutos.
- [ ] La línea de tiempo muestra al menos un evento de cada agente.
- [ ] Cada voto del jurado muestra su razón y su evidencia.
- [ ] El puntaje se mueve en pantalla y se ven 3 campañas eliminadas.
- [ ] El Revisor rechaza al menos una pieza en la demo y se ve la versión corregida.
- [ ] Las 4 piezas tienen el precio y el nombre exactos que dio el dueño.
- [ ] El .zip se descarga y abre en celular y en computadora.
- [ ] "Compartir por WhatsApp" abre WhatsApp con el mensaje y el link del resultado.
- [ ] El link de la pelea se puede abrir en otro dispositivo y reproduce la pelea.
- [ ] El plan Empresa usa el logo y los colores en las piezas.
- [ ] El plan Agencia muestra el contador del enjambre y el mapa de calor por segmento.
- [ ] Ningún error deja la pantalla en blanco: siempre hay un mensaje humano y un reintento.
- [ ] El README explica cómo correrlo con `.env.example`.

**Fotos de prueba:** jugo, café con postre, zapatilla y un producto empacado. Probar con fotos oscuras y con fondo desordenado.

## Prompt inicial para Claude Code

Copiar este texto en Claude Code, junto con el documento completo exportado (Markdown), dentro del repo vacío.

```text
Vas a construir Pulso, una app web para un hackathon cuyo tema es "Agentes para todos":
una persona común pide algo y recibe el trabajo terminado, no un chat.

Lee completo el documento adjunto "Pulso — Documento de contexto para desarrollar".
Es la fuente de verdad: producto, agentes, torneo, planes (Negocio, Empresa, Agencia),
diseño, stack, modelo de datos, eventos, contratos de agentes y criterios de aceptación.

Reglas:
1. Pulso NO es un chat. No agregues cajas de conversación.
2. Antes de cualquier interfaz, carga la skill frontend-design y sigue la sección de diseño.
3. Construye por hitos, en el orden del documento. Al terminar cada hito: prueba el flujo
   en el navegador (skill webapp-testing, ancho 390 px), haz commit y resume qué funciona.
4. Toda salida de modelo se valida con Zod; el precio y el nombre del negocio nunca salen
   de un modelo.
5. Cada paso de cada agente emite un evento visible en el Cuarto de Guerra.
6. Usa DeepSeek (deepseek-flash) por defecto y Gemini como respaldo, según LLM_PROVIDER.
7. Crea CLAUDE.md con las reglas del documento y un README con .env.example.

Empieza por el hito 1. Antes de escribir código, muéstrame en 10 líneas tu plan
para el hito 1 y las dependencias que vas a instalar.
```
