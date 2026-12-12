// Ayudas del Pedido: lista de distritos, precio, nota de voz e imagen. Todo corre en el navegador.

export const DISTRITOS = [
  // Lima Metropolitana
  "Ancón", "Ate", "Barranco", "Breña", "Carabayllo", "Chaclacayo", "Chorrillos", "Cieneguilla", "Comas",
  "El Agustino", "Independencia", "Jesús María", "La Molina", "La Victoria", "Lima Cercado", "Lince",
  "Los Olivos", "Lurigancho", "Lurín", "Magdalena del Mar", "Miraflores", "Pachacámac", "Pucusana",
  "Pueblo Libre", "Puente Piedra", "Punta Hermosa", "Punta Negra", "Rímac", "San Bartolo", "San Borja",
  "San Isidro", "San Juan de Lurigancho", "San Juan de Miraflores", "San Luis", "San Martín de Porres",
  "San Miguel", "Santa Anita", "Santa María del Mar", "Santa Rosa", "Santiago de Surco", "Surquillo",
  "Villa El Salvador", "Villa María del Triunfo", "Callao", "Bellavista", "La Perla", "Ventanilla",
  // Ciudades principales
  "Arequipa", "Trujillo", "Chiclayo", "Piura", "Cusco", "Huancayo", "Iquitos", "Tacna", "Ica", "Puno",
  "Pucallpa", "Cajamarca", "Ayacucho", "Chimbote", "Huánuco", "Tarapoto", "Juliaca", "Sullana", "Tumbes",
];

export const RUBROS = ["Jugos", "Café", "Postres", "Comida", "Bodega", "Ropa", "Zapatillas", "Belleza"];

export const OBJETIVOS = [
  { id: "mas_clientes", titulo: "Más clientes", texto: "Que vengan más personas" },
  { id: "lanzar_producto", titulo: "Lanzar producto", texto: "Dar a conocer algo nuevo" },
  { id: "promocion", titulo: "Promoción", texto: "Mover una oferta" },
] as const;

export const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** "6" → "S/ 6", "6.5" → "S/ 6.50", "6,50" → "S/ 6.50". Vacío si no es número. */
export function formatearPrecio(valor: string): string {
  const n = Number(valor.replace(",", ".").replace(/[^\d.]/g, ""));
  if (!valor.trim() || !Number.isFinite(n) || n <= 0) return "";
  return Number.isInteger(n) ? `S/ ${n}` : `S/ ${n.toFixed(2)}`;
}

/** Saca lo que se pueda de una nota dictada: precio y distrito. */
export function leerNota(texto: string): { precio?: string; distrito?: string } {
  const t = sinTildes(texto);
  const out: { precio?: string; distrito?: string } = {};
  const m = t.match(/(?:a|en|por|cuesta|vale|precio de)?\s*(?:s\/\.?\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:soles|sol|lucas|so\b)/)
    ?? t.match(/s\/\.?\s*(\d+(?:[.,]\d{1,2})?)/)
    ?? t.match(/(\d+)\s*(?:con|y)\s*(\d{1,2})\s*(?:centimos|soles)?/);
  if (m) out.precio = formatearPrecio(m[2] ? `${m[1]}.${m[2].padStart(2, "0")}` : m[1]);
  // El distrito más largo que aparezca gana ("San Juan de Lurigancho" antes que "San Juan").
  const d = [...DISTRITOS].sort((a, b) => b.length - a.length).find((x) => t.includes(sinTildes(x)));
  if (d) out.distrito = d;
  return out;
}

/** Carga una imagen (File, Blob o URL) a un elemento listo para dibujar. */
export function cargarImagen(src: Blob | string): Promise<HTMLImageElement> {
  return new Promise((ok, mal) => {
    const img = new Image();
    const url = typeof src === "string" ? src : URL.createObjectURL(src);
    img.onload = () => ok(img);
    img.onerror = () => mal(new Error("imagen"));
    img.src = url;
  });
}

/** Redimensiona a máx `lado` px y devuelve data URL (PNG si hay transparencia, si no JPEG 0.85). */
export function aDataURL(img: HTMLImageElement, { lado = 900, png = false } = {}): string {
  const k = Math.min(1, lado / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.round((img.naturalWidth || img.width) * k);
  const h = Math.round((img.naturalHeight || img.height) * k);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  if (!png) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); }
  ctx.drawImage(img, 0, 0, w, h);
  const url = png ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85);
  // ~1.5 MB de data URL como tope: si se pasa, bajamos el tamaño.
  if (url.length > 1_500_000 && lado > 500) return aDataURL(img, { lado: lado - 150, png });
  return url;
}

/** Recorta el fondo en el navegador. Si falla o tarda más de `ms`, devuelve null (plan B: foto completa). */
export async function recortarFondo(img: Blob, onProgreso: (p: number) => void, ms = 25_000): Promise<string | null> {
  const tarea = (async () => {
    const { removeBackground } = await import("@imgly/background-removal");
    const out = await removeBackground(img, {
      model: "isnet_quint8",
      output: { format: "image/png" },
      progress: (_k, actual, total) => total && onProgreso(Math.min(0.95, actual / total)),
    });
    return aDataURL(await cargarImagen(out), { png: true });
  })();
  const limite = new Promise<null>((r) => setTimeout(() => r(null), ms));
  try { return await Promise.race([tarea, limite]); } catch { return null; }
}
