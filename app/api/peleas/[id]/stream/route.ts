import { emit } from "@/lib/events";
import { estaCorriendo } from "@/lib/orquestador";
import { getEventos, getPelea, savePelea } from "@/lib/store";
import type { Evento } from "@/lib/types";

export const maxDuration = 300;

const LIMITE_MS = 280_000; // antes del maxDuration; el cliente reconecta con ?desde=
const CADA_MS = 400;

const terminal = (e: Evento) =>
  e.tipo === "entrega.lista" || (e.tipo === "fase" && (e.datos as { estado?: string } | undefined)?.estado === "fallida");

const TRABADA_MS = 330_000; // más que el maxDuration del orquestador: si nadie escribe, murió

/** Si la función que orquestaba murió a mitad de camino, la marca como fallida para que se pueda reintentar. */
async function destrabar(id: string, desde: number) {
  const p = await getPelea(id);
  if (!p || p.estado === "lista" || p.estado === "fallida" || estaCorriendo(id)) return;
  const [ultimo] = await getEventos(id, Math.max(0, desde - 1));
  const hora = ultimo ? Date.parse(ultimo.hora) : Date.parse(p.creada);
  if (Date.now() - hora < TRABADA_MS) return;
  await savePelea({ ...p, estado: "fallida", pasoFallido: p.estado });
  await emit(id, "orquestador", "fase", "Nos quedamos sin tiempo a mitad de la pelea. Puedes intentarlo de nuevo.", { estado: "fallida" });
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const desde0 = Number(new URL(req.url).searchParams.get("desde") ?? req.headers.get("last-event-id") ?? 0) || 0;
  const p0 = await getPelea(id);
  if (!p0) return Response.json({ error: "No encontramos esa pelea. Revisa el link." }, { status: 404 });

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      let desde = desde0;
      const inicio = Date.now();
      let ultimoPing = 0;
      let hueco = 0; // cuándo se vio un id faltante (0 = ninguno)
      const send = (s: string) => ctrl.enqueue(enc.encode(s));
      send("retry: 1500\n\n");
      try {
        while (!req.signal.aborted && Date.now() - inicio < LIMITE_MS) {
          // Con escrituras en paralelo un id puede aparecer antes que el anterior: solo se envía el tramo
          // contiguo, y un hueco se salta si dura más de 3 s (para no perder ni repetir eventos).
          const todos = (await getEventos(id, desde)).sort((a, b) => a.id - b.id);
          const nuevos: Evento[] = [];
          for (const e of todos) {
            if (e.id !== desde + 1) {
              if (!hueco) hueco = Date.now();
              if (Date.now() - hueco < 3000) break;
            }
            nuevos.push(e);
            desde = e.id;
            hueco = 0;
          }
          for (const e of nuevos) send(`id: ${e.id}\ndata: ${JSON.stringify(e)}\n\n`);
          if (!todos.length && desde === desde0 && (p0.estado === "lista" || p0.estado === "fallida")) break; // ya terminó y no hay nada nuevo
          // Un "fallida" viejo no corta el stream si la pelea se reintentó: se confirma con el estado guardado.
          if (nuevos.some(terminal)) {
            const p = await getPelea(id);
            if (p && (p.estado === "lista" || p.estado === "fallida")) break;
          }
          if (Date.now() - ultimoPing > 15_000) {
            send(": sigue latiendo\n\n"); ultimoPing = Date.now();
            if (!todos.length) await destrabar(id, desde);
          }
          await new Promise((r) => setTimeout(r, CADA_MS));
        }
      } catch (e) {
        console.error("[stream]", id, e);
      }
      try { ctrl.close(); } catch {}
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
