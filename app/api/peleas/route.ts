import { randomBytes } from "crypto";
import { after } from "next/server";
import { z } from "zod";
import { correrPelea } from "@/lib/orquestador";
import { savePelea } from "@/lib/store";
import type { Pelea } from "@/lib/types";

export const maxDuration = 300;

const dataUrl = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;
const texto = (max: number) => z.string().trim().min(1).max(max);

const Cuerpo = z.object({
  plan: z.enum(["negocio", "empresa", "agencia"]),
  foto: z.string().max(4_200_000, "La foto pesa más de 3 MB.").regex(dataUrl, "La foto no es una imagen válida."),
  fotoRecortada: z.boolean().default(false),
  negocio: z.object({
    nombre: texto(60), rubro: texto(40), producto: texto(80), precio: texto(20), distrito: texto(40),
    objetivo: z.enum(["mas_clientes", "lanzar_producto", "promocion"]),
    nota: z.string().trim().max(1500).optional(),
  }),
  marca: z.object({
    logo: z.string().max(1_500_000).regex(dataUrl).optional(),
    colores: z.array(z.string().regex(/^#[0-9a-fA-F]{3,8}$/)).max(3),
  }).optional(),
  segmentos: z.array(z.object({ id: z.string().regex(/^[\w-]{1,20}$/), nombre: texto(60), peso: z.number().min(0).max(1) })).max(6).optional(),
  brief: z.string().trim().max(2000).optional(),
});

export async function POST(req: Request) {
  let json: unknown;
  try { json = await req.json(); } catch { return Response.json({ error: "No pudimos leer el pedido. Inténtalo otra vez." }, { status: 400 }); }
  const r = Cuerpo.safeParse(json);
  if (!r.success) {
    // Solo la foto trae mensajes propios en español; el resto de mensajes de Zod son técnicos y en inglés.
    const i = r.error.issues[0];
    return Response.json({ error: i.path[0] === "foto" ? i.message : "Revisa los datos de tu negocio y prueba otra vez." }, { status: 400 });
  }
  const b = r.data;
  // El precio se guarda tal cual lo dio el dueño; solo se antepone "S/" si escribió solo el número.
  const precio = /^\d/.test(b.negocio.precio) ? `S/ ${b.negocio.precio}` : b.negocio.precio;
  const pelea: Pelea = {
    id: randomBytes(6).toString("base64url"),
    plan: b.plan, estado: "creada", creada: new Date().toISOString(),
    foto: b.foto, fotoRecortada: b.fotoRecortada,
    negocio: { ...b.negocio, precio },
    marca: b.marca, segmentos: b.segmentos?.length ? b.segmentos : undefined, brief: b.brief,
    jurados: [], campanas: [], votos: [], piezas: [],
  };
  await savePelea(pelea);
  after(() => correrPelea(pelea.id));
  return Response.json({ id: pelea.id }, { status: 201 });
}
