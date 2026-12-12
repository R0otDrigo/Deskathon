import { slugArchivo, volantePdf } from "@/lib/render";
import { disposicion, peleaLista } from "@/lib/render/rutas";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const p = await peleaLista(params);
  if (p instanceof Response) return p;
  return new Response(new Uint8Array(await volantePdf(p)), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": disposicion("inline", `volante-${slugArchivo(p.negocio.nombre)}.pdf`), "Cache-Control": "no-cache" },
  });
}
