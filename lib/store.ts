import { promises as fs } from "fs";
import path from "path";
import type { Evento, Pelea } from "./types";

// Upstash Redis REST si hay KV_REST_API_URL (producción en Vercel); si no, archivos en .data/ (local).
const KV_URL = process.env.KV_REST_API_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN;
const DIR = path.join(process.cwd(), ".data");
const TTL = 60 * 60 * 24 * 30; // 30 días

async function kv<T>(cmd: (string | number)[]): Promise<T> {
  const r = await fetch(KV_URL!, {
    method: "POST",
    headers: { Authorization: `Bearer ${KV_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`KV ${r.status}: ${await r.text()}`);
  return (await r.json()).result as T;
}

export async function savePelea(p: Pelea): Promise<void> {
  if (KV_URL) { await kv(["SET", `pelea:${p.id}`, JSON.stringify(p), "EX", TTL]); return; }
  await fs.mkdir(DIR, { recursive: true });
  const f = path.join(DIR, `${p.id}.json`);
  await fs.writeFile(f + ".tmp", JSON.stringify(p));
  await fs.rename(f + ".tmp", f);
}

export async function getPelea(id: string): Promise<Pelea | null> {
  if (!/^[\w-]+$/.test(id)) return null;
  if (KV_URL) {
    const s = await kv<string | null>(["GET", `pelea:${id}`]);
    return s ? JSON.parse(s) : null;
  }
  try { return JSON.parse(await fs.readFile(path.join(DIR, `${id}.json`), "utf8")); }
  catch { return null; }
}

const contadores = new Map<string, number>();

/** Agrega el evento y devuelve su id (orden). */
export async function appendEvento(e: Omit<Evento, "id">): Promise<Evento> {
  if (KV_URL) {
    // RPUSH devuelve el largo nuevo: sirve como id ordenado. El id se guarda aparte para no reescribir.
    const n = await kv<number>(["RPUSH", `eventos:${e.pelea}`, JSON.stringify(e)]);
    if (n === 1) await kv(["EXPIRE", `eventos:${e.pelea}`, TTL]);
    return { ...e, id: n };
  }
  await fs.mkdir(DIR, { recursive: true });
  const f = path.join(DIR, `${e.pelea}.events.jsonl`);
  if (!contadores.has(e.pelea)) {
    const prev = await fs.readFile(f, "utf8").catch(() => "");
    contadores.set(e.pelea, prev ? prev.trim().split("\n").length : 0);
  }
  const ev: Evento = { ...e, id: contadores.get(e.pelea)! + 1 };
  contadores.set(e.pelea, ev.id);
  await fs.appendFile(f, JSON.stringify(ev) + "\n");
  return ev;
}

/** Eventos con id > desde. */
export async function getEventos(pelea: string, desde = 0): Promise<Evento[]> {
  if (!/^[\w-]+$/.test(pelea)) return [];
  if (KV_URL) {
    const arr = await kv<string[]>(["LRANGE", `eventos:${pelea}`, desde, -1]);
    return arr.map((s, i) => ({ ...JSON.parse(s), id: desde + i + 1 }));
  }
  const txt = await fs.readFile(path.join(DIR, `${pelea}.events.jsonl`), "utf8").catch(() => "");
  return txt.split("\n").filter(Boolean).map((l) => JSON.parse(l) as Evento).filter((e) => e.id > desde);
}
