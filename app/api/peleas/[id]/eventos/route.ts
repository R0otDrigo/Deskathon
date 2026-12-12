import { connection } from "next/server";
import { getEventos, getPelea } from "@/lib/store";

// Plan B del panel de Deska: los eventos por consulta simple, sin stream.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const p = await getPelea(id);
  if (!p) return Response.json({ error: "No encontramos esa pelea. Revisa el link." }, { status: 404 });
  const desde = Number(new URL(req.url).searchParams.get("desde")) || 0;
  return Response.json({ estado: p.estado, eventos: await getEventos(id, desde) }, { headers: { "Cache-Control": "no-store" } });
}
