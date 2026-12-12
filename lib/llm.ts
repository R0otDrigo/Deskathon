import type { z } from "zod";

type Proveedor = "deepseek" | "gemini" | "demo";

export function proveedor(): Proveedor {
  const p = (process.env.LLM_PROVIDER || "deepseek") as Proveedor;
  if (p === "demo") return "demo";
  if (p === "deepseek" && process.env.DEEPSEEK_API_KEY) return "deepseek";
  if (p === "gemini" && process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.DEEPSEEK_API_KEY) return "deepseek";
  if (process.env.GEMINI_API_KEY) return "gemini";
  return "demo"; // sin claves: la app sigue funcionando con respuestas generadas en código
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

function parse(txt: string): unknown {
  const s = txt.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  return JSON.parse(s);
}

/**
 * Llama al modelo y valida con Zod. Reintenta (con el error de validación en el prompt) y,
 * si el principal falla, prueba el otro proveedor. Lanza si nada valida.
 */
export async function llmJson<T>(o: Opts<T>): Promise<T> {
  const p = proveedor();
  if (p === "demo") return o.schema.parse(o.demo());

  const orden: Proveedor[] = [p];
  const otro = p === "deepseek" ? "gemini" : "deepseek";
  if (process.env[otro === "gemini" ? "GEMINI_API_KEY" : "DEEPSEEK_API_KEY"]) orden.push(otro);

  const system = `${o.system}\n\nResponde SOLO con un objeto JSON válido, sin texto adicional.`;
  let ultimo: unknown;
  for (const prov of orden) {
    let user = o.user;
    for (let i = 0; i <= (o.intentos ?? 2); i++) {
      try {
        const call = prov === "deepseek" ? deepseek : gemini;
        const txt = await call(system, user, o.temperature ?? 0.4, o.images ?? []);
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
