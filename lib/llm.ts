import type { z } from "zod";

type Proveedor = "openllm" | "deepseek" | "gemini" | "demo";
type ProveedorReal = Exclude<Proveedor, "demo">;

const CLAVES: Record<ProveedorReal, () => string | undefined> = {
  openllm: () => process.env.OPENLLM_API_KEY,
  deepseek: () => process.env.DEEPSEEK_API_KEY,
  gemini: () => process.env.GEMINI_API_KEY,
};

/** Proveedores con clave configurada, en orden de preferencia. */
function disponibles(): ProveedorReal[] {
  return (["openllm", "deepseek", "gemini"] as const).filter((p) => CLAVES[p]());
}

export function proveedor(): Proveedor {
  const p = (process.env.LLM_PROVIDER || "").trim().toLowerCase();
  if (p === "demo") return "demo";
  const reales = disponibles();
  if (p === "openllm" || p === "deepseek" || p === "gemini") {
    if (reales.includes(p)) return p;
  }
  return reales[0] ?? "demo"; // sin claves: la app sigue funcionando con respuestas generadas en código
}

export const esDemo = () => proveedor() === "demo";

interface Opts<T> {
  schema: z.ZodType<T>;
  system: string;
  user: string;
  temperature?: number;
  images?: string[];       // data URLs (png/jpeg)
  demo: () => T;           // respuesta sin modelo (modo demo)
  intentos?: number;       // reintentos si no valida (por defecto 2 → 3 llamadas)
}

/** El contenido puede venir como texto o como lista de partes. */
function texto(contenido: unknown): string {
  if (typeof contenido === "string") return contenido;
  if (Array.isArray(contenido)) {
    return contenido
      .map((p) => (typeof p === "string" ? p : (p as { text?: string })?.text ?? ""))
      .join("");
  }
  return "";
}

/** OpenLLM: gateway compatible con la API de OpenAI (chat completions). */
async function openllm(system: string, user: string, temperature: number, images: string[]) {
  const base = (process.env.OPENLLM_BASE_URL || "https://www.openllm.sh/v1").replace(/\/+$/, "");
  const modelo = images.length
    ? process.env.OPENLLM_VISION_MODEL || process.env.OPENLLM_MODEL || "ultra"
    : process.env.OPENLLM_MODEL || "ultra";
  const content = images.length
    ? [{ type: "text", text: user }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))]
    : user;
  const r = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENLLM_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: modelo,
      temperature,
      messages: [{ role: "system", content: system }, { role: "user", content }],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) throw new Error(`OpenLLM ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return texto(j.choices?.[0]?.message?.content);
}

async function deepseek(system: string, user: string, temperature: number, images: string[]) {
  const content = images.length
    ? [{ type: "text", text: user }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))]
    : user;
  const r = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || "deepseek-flash",
      temperature,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content }],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) throw new Error(`DeepSeek ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json()).choices[0].message.content as string;
}

async function gemini(system: string, user: string, temperature: number, images: string[]) {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const parts: unknown[] = [{ text: user }];
  for (const url of images) {
    const m = /^data:([^;]+);base64,(.*)$/.exec(url);
    if (m) parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
  }
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts }],
        generationConfig: { temperature, responseMimeType: "application/json" },
      }),
      signal: AbortSignal.timeout(60_000),
    },
  );
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
}

const LLAMADAS: Record<ProveedorReal, (s: string, u: string, t: number, i: string[]) => Promise<string>> = {
  openllm,
  deepseek,
  gemini,
};

function parse(txt: string): unknown {
  const s = txt.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  return JSON.parse(s);
}

/**
 * Llama al modelo y valida con Zod. Reintenta (con el error de validación en el prompt) y,
 * si el principal falla, prueba los demás proveedores con clave. Lanza si nada valida.
 */
export async function llmJson<T>(o: Opts<T>): Promise<T> {
  const p = proveedor();
  if (p === "demo") return o.schema.parse(o.demo());

  const orden: ProveedorReal[] = [p, ...disponibles().filter((q) => q !== p)];

  const system = `${o.system}\n\nResponde SOLO con un objeto JSON válido, sin texto adicional.`;
  let ultimo: unknown;
  for (const prov of orden) {
    let user = o.user;
    for (let i = 0; i <= (o.intentos ?? 2); i++) {
      try {
        const txt = await LLAMADAS[prov](system, user, o.temperature ?? 0.4, o.images ?? []);
        const res = o.schema.safeParse(parse(txt));
        if (res.success) return res.data;
        ultimo = res.error;
        user = `${o.user}\n\nTu respuesta anterior no cumplió el esquema: ${res.error.message.slice(0, 500)}. Corrígela.`;
      } catch (e) {
        ultimo = e;
      }
    }
  }
  throw new Error(`El modelo no devolvió un JSON válido: ${String(ultimo).slice(0, 300)}`);
}
