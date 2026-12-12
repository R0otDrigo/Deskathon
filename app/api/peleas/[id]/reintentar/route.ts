import { after } from "next/server";
import { correrPelea, estaCorriendo } from "@/lib/orquestador";
import { getPelea, savePelea } from "@/lib/store";

export const maxDuration = 300;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getPelea(id);
  if (!p) return Response.json({ error: "No encontramos esa pelea. Revisa el link." }, { status: 404 });
  if (p.estado !== "fallida" || estaCorriendo(id)) {
    return Response.json({ error: "Esta pelea no está detenida; no hace falta reintentar." }, { status: 409 });
  }
  // Se marca antes de responder para que el stream no corte con el "fallida" anterior.
  await savePelea({ ...p, estado: "creada", pasoFallido: undefined });
  after(() => correrPelea(id));
  return Response.json({ id });
}
