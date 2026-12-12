import { slugArchivo, textosTxt } from "@/lib/render";
import { disposicion, peleaLista } from "@/lib/render/rutas";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const p = await peleaLista(params);
  if (p instanceof Response) return p;
  return new Response(textosTxt(p), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": disposicion("attachment", `textos-${slugArchivo(p.negocio.nombre)}.txt`), "Cache-Control": "no-cache" },
  });
}
