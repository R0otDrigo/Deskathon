import { piezaFinal, renderPieza } from "@/lib/render";
import { disposicion, peleaLista } from "@/lib/render/rutas";
import type { Formato } from "@/lib/types";

const FORMATOS: Formato[] = ["post", "historia", "banner", "volante"];

export async function GET(req: Request, { params }: { params: Promise<{ id: string; formato: string }> }) {
  const { formato } = await params;
  if (!FORMATOS.includes(formato as Formato))
    return Response.json({ error: "Ese formato no existe. Usa post, historia, banner o volante." }, { status: 404 });
  const p = await peleaLista(params);
  if (p instanceof Response) return p;
  const f = formato as Formato;
  const final = piezaFinal(p, f);
  const pedido = Number(new URL(req.url).searchParams.get("intento"));
  const intento = Number.isInteger(pedido) && pedido >= 1 && pedido <= 5 ? pedido : final.intento;
  // La plantilla de ese intento, si está registrada; si no, la del intento final.
  const plantilla = p.piezas.find((x) => x.formato === f && x.intento === intento)?.plantilla ?? final.plantilla;
  const png = await renderPieza(p, p.campanas.find((c) => c.id === p.ganadora)!, f, plantilla, intento);
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": disposicion("inline", `${f}.png`),
      // Con ?intento la imagen no cambia; sin él apunta al intento final, que puede avanzar.
      "Cache-Control": pedido ? "public, max-age=3600" : "no-cache",
    },
  });
}
