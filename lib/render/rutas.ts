// Ayuda compartida de las rutas de descarga: lee la pelea y responde 404 en lenguaje humano.
import { connection } from "next/server";
import { getPelea } from "../store";
import type { Pelea } from "../types";

export async function peleaLista(params: Promise<{ id: string }>): Promise<Pelea | Response> {
  await connection();
  const { id } = await params;
  const p = await getPelea(id);
  if (!p) return Response.json({ error: "No encontramos esa pelea. Revisa el link." }, { status: 404 });
  if (!p.campanas.some((c) => c.id === p.ganadora))
    return Response.json({ error: "La campaña ganadora todavía no está lista. Espera a que termine la pelea." }, { status: 404 });
  return p;
}

/** Content-Disposition con nombre ASCII y nombre UTF-8 (RFC 5987). */
export const disposicion = (tipo: "inline" | "attachment", nombre: string) =>
  `${tipo}; filename="${nombre.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(nombre)}`;
