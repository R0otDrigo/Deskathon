"use client";
/* eslint-disable @next/next/no-img-element -- fotos en data URL y PNG de la API: next/image no aporta aquí */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import type { Objetivo, Plan, Segmento } from "@/lib/types";
import { LineaPulso, Logo } from "@/components/ui";
import { DISTRITOS, OBJETIVOS, RUBROS, aDataURL, cargarImagen, formatearPrecio, leerNota, recortarFondo } from "./util";

type Foto = { vista: string; dato: string; recortada: boolean; limpiando: boolean; progreso: number };
type SegForm = Segmento & { pct: number };

const PLANES: { id: Plan; nombre: string }[] = [
  { id: "negocio", nombre: "Negocio" },
  { id: "empresa", nombre: "Empresa" },
  { id: "agencia", nombre: "Agencia" },
];
const PALETA = ["#e5243f", "#ff8a1f", "#ffc928", "#2fa35b", "#1f7ae0", "#6b3fd4", "#221b2e", "#ffffff"];

// Web Speech API: no viene tipada en lib.dom de TS.
type Reconocedor = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
  start(): void; stop(): void;
};
type ConReconocedor = { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
const claseVoz = () => typeof window === "undefined" ? undefined
  : (window as unknown as ConReconocedor).SpeechRecognition ?? (window as unknown as ConReconocedor).webkitSpeechRecognition;
const nada = () => () => {};

const campo = "mt-1.5 block w-full min-h-12 rounded-2xl border-2 border-line bg-card px-4 text-base text-ink placeholder:text-ink-soft/60 focus:border-pulse focus:outline-none";
const etiqueta = "block font-semibold text-ink";

export default function Pedido() {
  const router = useRouter();
  const [plan, setPlan] = useState<Plan>("negocio");
  const [paso, setPaso] = useState<"foto" | "datos">("foto");
  const [foto, setFoto] = useState<Foto | null>(null);
  const [errorFoto, setErrorFoto] = useState("");
  const [nombre, setNombre] = useState("");
  const [rubro, setRubro] = useState("");
  const [otroRubro, setOtroRubro] = useState(false);
  const [producto, setProducto] = useState("");
  const [precio, setPrecio] = useState("");
  const [distrito, setDistrito] = useState("");
  const [objetivo, setObjetivo] = useState<Objetivo>("mas_clientes");
  const [nota, setNota] = useState("");
  const [logo, setLogo] = useState("");
  const [colores, setColores] = useState<string[]>(["#e5243f", "#ffc928"]);
  const [segmentos, setSegmentos] = useState<SegForm[]>([]);
  const [brief, setBrief] = useState("");
  const [escuchando, setEscuchando] = useState(false);
  const [faltan, setFaltan] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState("");
  const reco = useRef<Reconocedor | null>(null);
  const turnoFoto = useRef(0);
  const fotoRef = useRef(foto);
  const hayVoz = useSyncExternalStore(nada, () => !!claseVoz(), () => false);
  const conMarca = plan !== "negocio";
  const maxSeg = plan === "agencia" ? 6 : 3;

  useEffect(() => () => reco.current?.stop(), []);
  useEffect(() => { fotoRef.current = foto; }, [foto]);

  async function elegirFoto(file: File | undefined) {
    if (!file) return;
    setErrorFoto("");
    const turno = ++turnoFoto.current;
    let img: HTMLImageElement;
    try { img = await cargarImagen(file); } catch {
      setErrorFoto("No pudimos leer la foto, ¿probamos con otra?");
      return;
    }
    const completa = aDataURL(img);
    setFoto({ vista: completa, dato: completa, recortada: false, limpiando: true, progreso: 0.05 });
    setPaso("datos");
    const recorte = await recortarFondo(file, (p) => {
      if (turno === turnoFoto.current) setFoto((f) => f && { ...f, progreso: p });
    });
    if (turno !== turnoFoto.current) return;
    setFoto((f) => f && (recorte
      ? { ...f, vista: recorte, dato: recorte, recortada: true, limpiando: false, progreso: 1 }
      : { ...f, limpiando: false, progreso: 1 }));
  }

  async function cargarEjemplo() {
    turnoFoto.current++;
    const img = await cargarImagen("/ejemplo/jugo.svg");
    const dato = aDataURL(img, { png: true, lado: 700 });
    setFoto({ vista: dato, dato, recortada: true, limpiando: false, progreso: 1 });
    setNombre("Juguería Doña Rosa");
    setRubro("Jugos"); setOtroRubro(false);
    setProducto("Jugo de papaya con naranja");
    setPrecio("6");
    setDistrito("Comas");
    setObjetivo("mas_clientes");
    setNota("Quiero que vengan más clientes en la mañana, antes de que se vayan a trabajar.");
    // Marca y grupos quedan listos aunque el plan sea Negocio: solo se envían en Empresa o Agencia.
    {
      setColores(["#e5243f", "#ff8a1f", "#2fa35b"]);
      setSegmentos([
        { id: "s1", nombre: "Trabajadores de la mañana", peso: 0, pct: 50 },
        { id: "s2", nombre: "Estudiantes", peso: 0, pct: 30 },
        { id: "s3", nombre: "Mamás del barrio", peso: 0, pct: 20 },
      ]);
      setBrief("La marca quiere subir ventas del desayuno entre 7 y 10 a. m. sin bajar el precio.");
    }
    setFaltan([]);
    setPaso("datos");
  }

  function dictar() {
    const Clase = claseVoz();
    if (!Clase) return;
    if (escuchando) { reco.current?.stop(); return; }
    const r = new Clase();
    r.lang = "es-PE"; r.interimResults = false; r.continuous = false;
    r.onresult = (e) => {
      const texto = Array.from(e.results).map((x) => x[0].transcript).join(" ").trim();
      if (!texto) return;
      setNota((n) => (n ? `${n} ${texto}` : texto));
      const { precio: p, distrito: d } = leerNota(texto);
      if (p) setPrecio((v) => v || p.replace("S/ ", ""));
      if (d) setDistrito((v) => v || d);
    };
    r.onend = () => setEscuchando(false);
    r.onerror = () => setEscuchando(false);
    reco.current = r;
    setEscuchando(true);
    r.start();
  }

  async function subirLogo(file: File | undefined) {
    if (!file) return;
    try { setLogo(aDataURL(await cargarImagen(file), { lado: 400, png: true })); } catch { setLogo(""); }
  }

  async function empezar() {
    const precioOk = formatearPrecio(precio);
    const f = [
      !foto && "foto", !nombre.trim() && "nombre", !producto.trim() && "producto",
      !precioOk && "precio", !distrito.trim() && "distrito",
    ].filter(Boolean) as string[];
    setFaltan(f);
    if (f.length) {
      document.getElementById(`campo-${f[0]}`)?.focus();
      return;
    }
    setEnviando(true); setErrorEnvio("");
    // Si el recorte sigue trabajando, esperamos un poco (máx. lo que queda de sus 25 s).
    for (let i = 0; i < 60 && fotoRef.current?.limpiando; i++) await new Promise((r) => setTimeout(r, 500));
    const actual = fotoRef.current!;
    const total = segmentos.reduce((s, x) => s + x.pct, 0) || 1;
    const segs = segmentos.filter((s) => s.nombre.trim()).map((s) => ({
      id: s.id, nombre: s.nombre.trim(),
      peso: plan === "agencia" ? +(s.pct / total).toFixed(3) : +(1 / segmentos.length).toFixed(3),
    }));
    const body = {
      plan,
      foto: actual.dato,
      fotoRecortada: actual.recortada,
      negocio: {
        nombre: nombre.trim(), rubro: rubro.trim() || "Comida", producto: producto.trim(),
        precio: precioOk, distrito: distrito.trim(), objetivo, ...(nota.trim() ? { nota: nota.trim() } : {}),
      },
      ...(conMarca ? { marca: { ...(logo ? { logo } : {}), colores }, segmentos: segs } : {}),
      ...(plan === "agencia" && brief.trim() ? { brief: brief.trim() } : {}),
    };
    try {
      const r = await fetch("/api/peleas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.id) throw new Error(j.error || "No pudimos empezar la pelea. Revisa tu conexión y prueba otra vez.");
      router.push(`/pelea/${j.id}`);
    } catch (e) {
      setErrorEnvio(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "No pudimos conectarnos. Revisa tu internet y prueba otra vez.");
      setEnviando(false);
    }
  }

  const falta = (k: string) => faltan.includes(k);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pb-36 pt-4">
      <header className="flex items-center justify-between gap-2">
        <Logo />
        <div role="radiogroup" aria-label="Plan" className="flex rounded-full bg-card p-1 shadow-soft">
          {PLANES.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={plan === p.id} onClick={() => setPlan(p.id)}
              className={`min-h-11 rounded-full px-2.5 text-sm font-semibold transition-colors sm:px-4 ${plan === p.id ? "bg-ink text-white" : "text-ink-soft hover:text-ink"}`}>
              {p.nombre}
            </button>
          ))}
        </div>
      </header>

      <ol className="mt-6 flex items-center gap-2 text-sm font-medium text-ink-soft" aria-label="Pasos">
        {["Foto", "Datos", "Pelea"].map((t, i) => {
          const activo = (paso === "foto" ? 0 : 1) === i;
          const hecho = (paso === "foto" ? 0 : 1) > i;
          return (
            <li key={t} className="flex items-center gap-2" aria-current={activo ? "step" : undefined}>
              <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${activo ? "bg-pulse text-white" : hecho ? "bg-ok text-white" : "bg-line text-ink-soft"}`}>
                {hecho ? "✓" : i + 1}
              </span>
              <span className={activo ? "text-ink" : ""}>{t}</span>
              {i < 2 && <span className="h-px w-5 bg-line" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>

      <AnimatePresence mode="wait" initial={false}>
        {paso === "foto" ? (
          <motion.section key="foto" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} className="mt-8">
            <h1 className="text-[2.1rem] font-extrabold leading-[1.08] text-ink sm:text-5xl">
              Tómale el pulso a tu campaña antes de lanzarla.
            </h1>
            <p className="mt-4 max-w-md text-lg text-ink-soft">
              Toma una foto de tu producto. Seis campañas pelean frente a compradores de tu barrio y te llega la ganadora, lista para publicar e imprimir.
            </p>

            <label className="group relative mt-8 flex min-h-56 cursor-pointer flex-col items-center justify-center gap-3 overflow-hidden rounded-[28px] border-2 border-dashed border-pulse/40 bg-card p-6 text-center shadow-soft transition hover:border-pulse focus-within:border-pulse">
              <input type="file" accept="image/*" capture="environment" className="sr-only" id="campo-foto"
                onChange={(e) => elegirFoto(e.target.files?.[0])} />
              <span className="grid h-20 w-20 place-items-center rounded-full bg-pulse text-white shadow-lift transition group-hover:scale-105">
                <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" /><circle cx="12" cy="13" r="3.5" />
                </svg>
              </span>
              <span className="font-display text-xl font-bold text-ink">Tomar foto del producto</span>
              <span className="text-sm text-ink-soft">Con buena luz y el producto al centro</span>
              <LineaPulso className="absolute bottom-3 right-4 h-6 w-16 text-pulse/50" vivo={false} />
            </label>
            {errorFoto && <p role="alert" className="mt-3 rounded-2xl bg-pulse-soft px-4 py-3 font-medium text-pulse-deep">{errorFoto}</p>}

            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border-2 border-line bg-card px-3 text-center font-semibold text-ink hover:border-ink/30 focus-within:border-pulse">
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => elegirFoto(e.target.files?.[0])} />
                Subir de la galería
              </label>
              <button type="button" onClick={cargarEjemplo}
                className="min-h-12 rounded-2xl bg-ink px-3 font-semibold text-white hover:bg-ink/90">
                Probar con un ejemplo
              </button>
            </div>
            <p className="mt-6 text-sm text-ink-soft">Sin cuenta ni registro. Toma de 1 a 3 minutos.</p>
          </motion.section>
        ) : (
          <motion.section key="datos" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} className="mt-6">
            {foto && <TarjetaFoto foto={foto} onCambiar={() => { turnoFoto.current++; setFoto(null); setPaso("foto"); }} />}

            <h2 className="mt-8 text-2xl font-bold">Cuéntanos de tu negocio</h2>
            <p className="mt-1 text-ink-soft">Con esto tus compradores de prueba saben qué ofreces.</p>

            {hayVoz && (
              <button type="button" onClick={dictar} aria-pressed={escuchando}
                className={`mt-5 flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left font-semibold transition ${escuchando ? "bg-pulse text-white shadow-lift" : "bg-pulse-soft text-pulse-deep hover:bg-pulse/15"}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${escuchando ? "bg-white/20" : "bg-white"}`}>
                  <svg viewBox="0 0 24 24" className={`h-5 w-5 ${escuchando ? "beat" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
                  </svg>
                </span>
                <span>
                  {escuchando ? "Te escucho… toca para terminar" : "Dictar con mi voz"}
                  <span className={`block text-sm font-normal ${escuchando ? "text-white/85" : "text-pulse-deep/80"}`}>
                    Ej.: “Vendo jugo de papaya a 6 soles en Comas”
                  </span>
                </span>
              </button>
            )}
            {nota && (
              <figure className="mt-3 rounded-2xl border-l-4 border-pulse bg-card px-4 py-3 shadow-soft">
                <blockquote className="text-ink">“{nota}”</blockquote>
                <button type="button" onClick={() => setNota("")} className="mt-1 min-h-11 text-sm font-semibold text-ink-soft underline underline-offset-4">Borrar nota</button>
              </figure>
            )}

            <div className="mt-6 space-y-5">
              <div>
                <label htmlFor="campo-nombre" className={etiqueta}>Nombre de tu negocio</label>
                <input id="campo-nombre" className={campo} value={nombre} onChange={(e) => setNombre(e.target.value)}
                  placeholder="Juguería Doña Rosa" autoComplete="organization" aria-invalid={falta("nombre")} />
                {falta("nombre") && <Falta>Escribe el nombre como lo conocen tus clientes.</Falta>}
              </div>

              <fieldset>
                <legend className={etiqueta}>¿Qué vendes?</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {RUBROS.map((r) => (
                    <Chip key={r} activo={!otroRubro && rubro === r} onClick={() => { setRubro(r); setOtroRubro(false); }}>{r}</Chip>
                  ))}
                  <Chip activo={otroRubro} onClick={() => { setOtroRubro(true); setRubro(""); }}>Otro</Chip>
                </div>
                {otroRubro && (
                  <input aria-label="Tu rubro" className={campo} value={rubro} onChange={(e) => setRubro(e.target.value)} placeholder="Ferretería, librería…" autoFocus />
                )}
              </fieldset>

              <div className="grid grid-cols-[1fr_8.5rem] gap-3">
                <div className="min-w-0">
                  <label htmlFor="campo-producto" className={etiqueta}>Producto</label>
                  <input id="campo-producto" className={campo} value={producto} onChange={(e) => setProducto(e.target.value)}
                    placeholder="Jugo de papaya" aria-invalid={falta("producto")} />
                </div>
                <div>
                  <label htmlFor="campo-precio" className={etiqueta}>Precio</label>
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-ink-soft">S/</span>
                    <input id="campo-precio" className={`${campo} mt-0! pl-10`} value={precio} inputMode="decimal" placeholder="6.00"
                      onChange={(e) => setPrecio(e.target.value.replace(/[^\d.,]/g, ""))} aria-invalid={falta("precio")} />
                  </div>
                </div>
              </div>
              {(falta("producto") || falta("precio")) && <Falta>Dinos qué producto es y a cuánto lo vendes.</Falta>}

              <div>
                <label htmlFor="campo-distrito" className={etiqueta}>Distrito o ciudad</label>
                <input id="campo-distrito" list="distritos" className={campo} value={distrito} onChange={(e) => setDistrito(e.target.value)}
                  placeholder="Comas" autoComplete="address-level2" aria-invalid={falta("distrito")} />
                <datalist id="distritos">{DISTRITOS.map((d) => <option key={d} value={d} />)}</datalist>
                {falta("distrito") && <Falta>Así buscamos a tu competencia y a tus vecinos.</Falta>}
              </div>

              <fieldset>
                <legend className={etiqueta}>¿Qué quieres lograr?</legend>
                <div role="radiogroup" className="mt-2 grid grid-cols-3 gap-2">
                  {OBJETIVOS.map((o) => (
                    <button key={o.id} type="button" role="radio" aria-checked={objetivo === o.id} onClick={() => setObjetivo(o.id)}
                      className={`min-h-20 rounded-2xl border-2 p-2.5 text-left transition ${objetivo === o.id ? "border-pulse bg-pulse-soft" : "border-line bg-card hover:border-ink/25"}`}>
                      <span className="block font-display text-[15px] font-bold leading-tight text-ink">{o.titulo}</span>
                      <span className="mt-1 block text-xs leading-snug text-ink-soft">{o.texto}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              {conMarca && (
                <section className="rounded-3xl bg-card p-5 shadow-soft" aria-labelledby="t-marca">
                  <h3 id="t-marca" className="text-lg font-bold">Tu marca</h3>
                  <p className="text-sm text-ink-soft">Las piezas salen con tu logo y tus colores.</p>
                  <div className="mt-4 flex items-center gap-4">
                    <label className="grid h-20 w-20 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-line bg-paper text-center text-xs font-semibold text-ink-soft focus-within:border-pulse">
                      <input type="file" accept="image/*" className="sr-only" onChange={(e) => subirLogo(e.target.files?.[0])} aria-label="Subir logo" />
                      {logo ? <img src={logo} alt="Tu logo" className="h-full w-full object-contain p-2" /> : "Subir logo"}
                    </label>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">Colores (2 o 3)</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {PALETA.map((c) => {
                          const on = colores.includes(c);
                          return (
                            <button key={c} type="button" aria-pressed={on} aria-label={`Color ${c}`}
                              onClick={() => setColores((cs) => on ? (cs.length > 2 ? cs.filter((x) => x !== c) : cs) : (cs.length < 3 ? [...cs, c] : [...cs.slice(1), c]))}
                              className={`h-11 w-11 rounded-full border-2 transition ${on ? "scale-105 border-ink ring-2 ring-ink/20" : "border-line"}`}
                              style={{ background: c }} />
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <h3 className="mt-6 text-lg font-bold">Tus clientes</h3>
                  <p className="text-sm text-ink-soft">Hasta {maxSeg} grupos. Te decimos qué campaña prefiere cada uno.</p>
                  <ul className="mt-3 space-y-3">
                    {segmentos.map((s, i) => (
                      <li key={s.id} className="rounded-2xl bg-paper p-3">
                        <div className="flex gap-2">
                          <input aria-label={`Grupo ${i + 1}`} className={`${campo} mt-0!`} value={s.nombre} placeholder="Ej.: estudiantes"
                            onChange={(e) => setSegmentos((ss) => ss.map((x) => x.id === s.id ? { ...x, nombre: e.target.value } : x))} />
                          <button type="button" aria-label={`Quitar grupo ${i + 1}`} onClick={() => setSegmentos((ss) => ss.filter((x) => x.id !== s.id))}
                            className="min-h-12 min-w-12 rounded-2xl text-xl text-ink-soft hover:bg-line">×</button>
                        </div>
                        {plan === "agencia" && (
                          <label className="mt-2 flex items-center gap-3 text-sm text-ink-soft">
                            Peso
                            <input type="range" min={5} max={100} step={5} value={s.pct} className="h-11 flex-1 accent-pulse"
                              onChange={(e) => setSegmentos((ss) => ss.map((x) => x.id === s.id ? { ...x, pct: +e.target.value } : x))} />
                            <span className="w-12 text-right font-semibold text-ink">
                              {Math.round((s.pct / (segmentos.reduce((a, b) => a + b.pct, 0) || 1)) * 100)}%
                            </span>
                          </label>
                        )}
                      </li>
                    ))}
                  </ul>
                  {segmentos.length < maxSeg && (
                    <button type="button" className="mt-3 min-h-12 w-full rounded-2xl border-2 border-dashed border-line font-semibold text-ink-soft hover:border-ink/30 hover:text-ink"
                      onClick={() => setSegmentos((ss) => [...ss, { id: `s${Date.now().toString(36)}`, nombre: "", peso: 0, pct: 30 }])}>
                      + Agregar grupo de clientes
                    </button>
                  )}

                  {plan === "agencia" && (
                    <div className="mt-6">
                      <label htmlFor="campo-brief" className={etiqueta}>Lo que pide tu cliente</label>
                      <textarea id="campo-brief" rows={3} className={`${campo} py-3`} value={brief} onChange={(e) => setBrief(e.target.value)}
                        placeholder="Objetivo, tono, lo que no se debe decir…" />
                    </div>
                  )}
                </section>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {paso === "datos" && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
          <div className="mx-auto max-w-xl">
            {errorEnvio && (
              <p role="alert" className="mb-2 rounded-2xl bg-pulse-soft px-4 py-2 text-sm font-medium text-pulse-deep">{errorEnvio}</p>
            )}
            <button type="button" onClick={empezar} disabled={enviando}
              className="flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl bg-pulse font-display text-lg font-bold text-white shadow-lift transition hover:bg-pulse-deep disabled:opacity-90">
              {enviando ? (
                <><LineaPulso className="h-6 w-14 text-white" />{foto?.limpiando ? "Terminando de limpiar la foto…" : "Preparando la pelea…"}</>
              ) : errorEnvio ? "Intentar otra vez" : "Empezar la pelea"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function TarjetaFoto({ foto, onCambiar }: { foto: Foto; onCambiar: () => void }) {
  return (
    <div className="flex items-center gap-4 rounded-3xl bg-card p-3 shadow-soft">
      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-[repeating-conic-gradient(#f6ebe6_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
        <img src={foto.vista} alt="Foto de tu producto" className="h-full w-full object-contain" />
        {foto.limpiando && (
          <motion.span aria-hidden="true" className="absolute inset-x-0 h-1 bg-pulse shadow-[0_0_12px_#e5243f]"
            animate={{ top: ["0%", "100%", "0%"] }} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }} />
        )}
      </div>
      <div className="min-w-0 flex-1" aria-live="polite">
        {foto.limpiando ? (
          <>
            <p className="font-semibold text-ink">Limpiando el fondo…</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={Math.round(foto.progreso * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Limpiando el fondo">
              <div className="h-full rounded-full bg-pulse transition-[width]" style={{ width: `${Math.max(8, foto.progreso * 100)}%` }} />
            </div>
            <p className="mt-1 text-sm text-ink-soft">Puedes seguir llenando tus datos.</p>
          </>
        ) : (
          <>
            <p className="font-semibold text-ink">{foto.recortada ? "Foto lista, fondo limpio" : "Foto lista"}</p>
            <p className="text-sm text-ink-soft">{foto.recortada ? "Tu producto quedó listo para las piezas." : "Usaremos tu foto completa con un marco."}</p>
          </>
        )}
        <button type="button" onClick={onCambiar} className="mt-1 min-h-11 text-sm font-semibold text-pulse-deep underline underline-offset-4">Cambiar foto</button>
      </div>
    </div>
  );
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={activo} onClick={onClick}
      className={`min-h-11 rounded-full border-2 px-4 font-medium transition ${activo ? "border-ink bg-ink text-white" : "border-line bg-card text-ink hover:border-ink/30"}`}>
      {children}
    </button>
  );
}

function Falta({ children }: { children: React.ReactNode }) {
  return <p className="mt-1.5 text-sm font-medium text-pulse-deep">{children}</p>;
}
