import { connection } from "next/server";
import { getPelea } from "@/lib/store";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const p = await getPelea(id);
  if (!p) return Response.json({ error: "No encontramos esa pelea. Revisa el link." }, { status: 404 });
  return Response.json(p, { headers: { "Cache-Control": "no-store" } });
}
