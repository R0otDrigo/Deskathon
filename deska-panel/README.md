# Panel de Deska: Pulso, Cuarto de Guerra

Panel comunitario en HTML, CSS y JS puros. Lanza una pelea de ejemplo (juguería en Comas) contra el backend desplegado de Pulso y muestra el Cuarto de Guerra simplificado en vivo: fases, duelo activo, campañas con su puntaje, lo que hace cada agente y la ganadora. Sin rooms.

## Instalar en local

1. Deska 1.26.0 o superior.
2. En `panel.json`, cambia `network` por el host de tu despliegue (por ejemplo `pulso-xyz.vercel.app`; solo el host, sin `https://`). Deska bloquea cualquier host no declarado.
3. Marketplace › Build a panel › **Load a folder** y elige esta carpeta.
4. En el panel, toca **Servidor** y escribe la misma dirección con `https://`. Se guarda con `deska.storage`.

## Requisito del backend

El panel corre con origen opaco (`Origin: null`). Las rutas `/api/peleas/*` deben responder `Access-Control-Allow-Origin: *` y atender el `OPTIONS` previo del `POST /api/peleas` (cabecera `Content-Type`). Sin esto, el panel muestra "No pudimos conectarnos con Pulso".

## Archivos

- `panel.json`: manifiesto (permiso `open-url` para abrir el resultado).
- `index.html`, `app.css`, `app.js`: la interfaz. El stream se lee con `fetch` (el sandbox no garantiza `EventSource`) y reconecta con `?desde=` si se corta.
- `jugo.svg`: foto de ejemplo, se convierte a PNG en el panel.
- `screenshots/`: captura para enviarlo a revisión.
