import { paqueteZip, slugArchivo } from "@/lib/render";
import { disposicion, peleaLista } from "@/lib/render/rutas";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const p = await peleaLista(params);
  if (p instanceof Response) return p;
  return new Response(new Uint8Array(await paqueteZip(p)), {
    headers: { "Content-Type": "application/zip", "Content-Disposition": disposicion("attachment", `pulso-${slugArchivo(p.negocio.nombre)}.zip`), "Cache-Control": "no-cache" },
  });
}
