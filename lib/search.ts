// Búsqueda web para la Investigadora (Tavily).

export interface Resultado { titulo: string; url: string; contenido: string }

export const hayBusqueda = () => Boolean(process.env.TAVILY_API_KEY);

export async function buscar(query: string, max = 5): Promise<Resultado[]> {
  const r = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.TAVILY_API_KEY}` },
    body: JSON.stringify({
      api_key: process.env.TAVILY_API_KEY,
      query,
      max_results: max,
      search_depth: "basic",
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new Error(`Tavily ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = (await r.json()) as { results?: { title: string; url: string; content: string }[] };
  return (j.results ?? []).map((x) => ({ titulo: x.title, url: x.url, contenido: (x.content || "").slice(0, 600) }));
}
