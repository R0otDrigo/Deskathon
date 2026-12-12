"use client";
/* eslint-disable @next/next/no-img-element -- fotos en data URL y PNG de la API: next/image no aporta aquí */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import type { Objetivo, Plan, Segmento } from "@/lib/types";
import { LineaPulso, Logo } from "@/components/ui";
import Camara from "./Camara";
import { DISTRITOS, OBJETIVOS, RUBROS, aDataURL, cargarImagen, formatearPrecio, leerNota, recortarFondo, sinTildes } from "./util";

type Foto = { vista: string; dato: string; recortada: boolean; limpiando: boolean; progreso: number };
type SegForm = Segmento & { pct: number };
type Paso = "nombre" | "que" | "precio" | "distrito" | "objetivo" | "marca" | "clientes" | "brief" | "listo";

const PLANES: { id: Plan; nombre: string }[] = [
  { id: "negocio", nombre: "Negocio" },
  { id: "empresa", nombre: "Empresa" },
  { id: "agencia", nombre: "Agencia" },
];
const PALETA = ["#e5243f", "#ff8a1f", "#ffc928", "#2fa35b", "#1f7ae0", "#6b3fd4", "#221b2e", "#ffffff"];
const POPULARES = ["Comas", "San Juan de Lurigancho", "Los Olivos", "Villa El Salvador", "Ate", "Arequipa"];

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

// text-lg (18 px): por encima de 16 px para que iOS no haga zoom al enfocar.
const campo = "block w-full min-h-14 rounded-2xl border-2 border-ink/15 bg-card px-4 text-lg text-ink placeholder:text-ink-soft/55 focus:border-ink focus:outline-none";

export default function Pedido() {
  const router = useRouter();
  const [plan, setPlan] = useState<Plan>("negocio");
  const [vista, setVista] = useState<"camara" | "hoja">("camara");
  const [paso, setPaso] = useState<Paso>("nombre");
  const [atras, setAtras] = useState(false);
  const [avanzo, setAvanzo] = useState(false);
  const [desdeListo, setDesdeListo] = useState(false);
  const [falta, setFalta] = useState<Paso | null>(null);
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
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState("");
  const reco = useRef<Reconocedor | null>(null);
  const turnoFoto = useRef(0);
  const fotoRef = useRef(foto);
  const hayVoz = useSyncExternalStore(nada, () => !!claseVoz(), () => false);
  const conMarca = plan !== "negocio";
  const maxSeg = plan === "agencia" ? 6 : 3;

  const pasos: Paso[] = ["nombre", "que", "precio", "distrito", "objetivo",
    ...(conMarca ? ["marca", "clientes"] as Paso[] : []), ...(plan === "agencia" ? ["brief"] as Paso[] : []), "listo"];
  // Si cambian de plan y el paso ya no existe (p. ej. "marca" en Negocio), vamos al resumen.
  const actual: Paso = pasos.includes(paso) ? paso : "listo";
  const idx = pasos.indexOf(actual);
  const total = pasos.length - 1;
  const precioOk = formatearPrecio(precio);

  useEffect(() => () => reco.current?.stop(), []);
  useEffect(() => { fotoRef.current = foto; }, [foto]);

  async function elegirFoto(file: File) {
    setErrorFoto("");
    const turno = ++turnoFoto.current;
    let img: HTMLImageElement;
    try { img = await cargarImagen(file); } catch {
      setErrorFoto("No pudimos leer la foto, ¿probamos con otra?");
      return;
    }
    const completa = aDataURL(img);
    setFoto({ vista: completa, dato: completa, recortada: false, limpiando: true, progreso: 0.05 });
    setVista("hoja");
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
    setColores(["#e5243f", "#ff8a1f", "#2fa35b"]);
    setSegmentos([
      { id: "s1", nombre: "Trabajadores de la mañana", peso: 0, pct: 50 },
      { id: "s2", nombre: "Estudiantes", peso: 0, pct: 30 },
      { id: "s3", nombre: "Mamás del barrio", peso: 0, pct: 20 },
    ]);
    setBrief("La marca quiere subir ventas del desayuno entre 7 y 10 a. m. sin bajar el precio.");
    setFalta(null);
    ir("listo", false);
    setVista("hoja");
  }

  function ir(p: Paso, enfocar = true) {
    setAtras(pasos.indexOf(p) < idx);
    setAvanzo(enfocar);
    setFalta(null);
    setPaso(p);
  }

  const vacio = (p: Paso) =>
    (p === "nombre" && !nombre.trim()) || (p === "que" && !producto.trim())
    || (p === "precio" && !precioOk) || (p === "distrito" && !distrito.trim());

  function siguiente() {
    if (vacio(actual)) { setFalta(actual); document.getElementById(`campo-${actual}`)?.focus(); return; }
    ir(desdeListo ? "listo" : pasos[idx + 1]);
    if (desdeListo) setDesdeListo(false);
  }

  function volver() {
    if (idx === 0) { setVista("camara"); return; }
    setDesdeListo(false);
    ir(pasos[idx - 1], false);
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
    if (!foto) { setVista("camara"); return; }
    const primero = pasos.find(vacio);
    if (primero) { ir(primero); setFalta(primero); return; }
    setEnviando(true); setErrorEnvio("");
    // Si el recorte sigue trabajando, esperamos un poco (máx. lo que queda de sus 25 s).
    for (let i = 0; i < 60 && fotoRef.current?.limpiando; i++) await new Promise((r) => setTimeout(r, 500));
    const ahora = fotoRef.current!;
    const suma = segmentos.reduce((s, x) => s + x.pct, 0) || 1;
    const segs = segmentos.filter((s) => s.nombre.trim()).map((s) => ({
      id: s.id, nombre: s.nombre.trim(),
      peso: plan === "agencia" ? +(s.pct / suma).toFixed(3) : +(1 / segmentos.length).toFixed(3),
    }));
    const body = {
      plan,
      foto: ahora.dato,
      fotoRecortada: ahora.recortada,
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

  const planes = (
    <div role="radiogroup" aria-label="Plan" className="flex rounded-full bg-ink/70 p-1 backdrop-blur">
      {PLANES.map((p) => (
        <button key={p.id} type="button" role="radio" aria-checked={plan === p.id} onClick={() => setPlan(p.id)}
          className={`min-h-11 rounded-full px-2.5 text-sm max-[379px]:px-2 font-semibold transition-colors ${plan === p.id ? "bg-white text-ink" : "text-night-ink/80 hover:text-white"}`}>
          {p.nombre}
        </button>
      ))}
    </div>
  );

  const sugeridos = distrito.trim()
    ? DISTRITOS.filter((d) => d !== distrito && sinTildes(d).includes(sinTildes(distrito.trim()))).slice(0, 6)
    : POPULARES;
  const objetivoTxt = OBJETIVOS.find((o) => o.id === objetivo)?.titulo ?? "";
  const aviso = (t: string) => falta === actual && <p role="alert" className="mt-2 font-semibold text-pulse-deep">{t}</p>;

  const contenido: Record<Paso, React.ReactNode> = {
    nombre: (
      <Pregunta para="campo-nombre" titulo="¿Cómo se llama tu negocio?" ayuda="Como te conocen tus clientes.">
        <input id="campo-nombre" name="negocio" className={campo} value={nombre} onChange={(e) => setNombre(e.target.value)}
          placeholder="Juguería Doña Rosa…" autoComplete="organization" enterKeyHint="next" autoFocus={avanzo} aria-invalid={falta === "nombre"} />
        {aviso("Escribe el nombre de tu negocio para seguir.")}
        {hayVoz && !nota && (
          <p className="mt-3 text-ink-soft">¿Apurado? Toca el micrófono y cuéntamelo: “Vendo jugo de papaya a 6 soles en Comas”.</p>
        )}
      </Pregunta>
    ),
    que: (
      <Pregunta titulo="¿Qué vendes?" ayuda="Elige tu rubro y escribe el producto de la foto.">
        <div className="-mx-1 flex flex-wrap gap-2" role="group" aria-label="Rubro">
          {RUBROS.map((r) => (
            <Chip key={r} activo={!otroRubro && rubro === r} onClick={() => { setRubro(r); setOtroRubro(false); }}>{r}</Chip>
          ))}
          <Chip activo={otroRubro} onClick={() => { setOtroRubro(true); setRubro(""); }}>Otro</Chip>
        </div>
        {otroRubro && (
          <input aria-label="Tu rubro" name="rubro" className={`${campo} mt-3`} value={rubro} onChange={(e) => setRubro(e.target.value)}
            placeholder="Ferretería, librería…" autoComplete="off" enterKeyHint="next" />
        )}
        <label htmlFor="campo-que" className="mt-4 block font-semibold">Producto</label>
        <input id="campo-que" name="producto" className={`${campo} mt-1.5`} value={producto} onChange={(e) => setProducto(e.target.value)}
          placeholder="Jugo de papaya…" autoComplete="off" enterKeyHint="next" aria-invalid={falta === "que"} />
        {aviso("Dinos qué producto es.")}
      </Pregunta>
    ),
    precio: (
      <Pregunta para="campo-precio" titulo="¿A cuánto lo vendes?" ayuda="El precio sale tal cual en tus piezas.">
        <div className="mx-auto mt-1 flex w-fit -rotate-2 items-center gap-2 border-[3px] border-ink bg-sol px-5 py-2 shadow-cartel focus-within:outline focus-within:outline-3 focus-within:outline-offset-4 focus-within:outline-pulse">
          <span className="text-4xl font-extrabold" aria-hidden="true">S/</span>
          <input id="campo-precio" name="precio" value={precio} inputMode="decimal" placeholder="0.00" autoComplete="off" enterKeyHint="next"
            autoFocus={avanzo} aria-invalid={falta === "precio"} style={{ outline: "none" }}
            onChange={(e) => setPrecio(e.target.value.replace(/[^\d.,]/g, ""))}
            className="w-[5.5ch] bg-transparent text-6xl font-extrabold tabular-nums text-ink placeholder:text-ink/30 focus:outline-none" />
        </div>
        {aviso("Escribe el precio en soles, por ejemplo 6 o 6.50.")}
      </Pregunta>
    ),
    distrito: (
      <Pregunta para="campo-distrito" titulo="¿En qué distrito vendes?" ayuda="Así buscamos a tu competencia y a tus vecinos.">
        <input id="campo-distrito" name="distrito" className={campo} value={distrito} onChange={(e) => setDistrito(e.target.value)}
          placeholder="Comas…" autoComplete="address-level2" enterKeyHint="next" autoFocus={avanzo} aria-invalid={falta === "distrito"} />
        {sugeridos.length > 0 && (
          <div className="-mx-1 mt-3 flex flex-wrap gap-2" role="group" aria-label="Distritos sugeridos">
            {sugeridos.map((d) => <Chip key={d} activo={false} onClick={() => setDistrito(d)}>{d}</Chip>)}
          </div>
        )}
        {aviso("Escribe tu distrito o ciudad.")}
      </Pregunta>
    ),
    objetivo: (
      <Pregunta titulo="¿Qué quieres lograr?" ayuda="Las campañas pelean por esto.">
        <div role="radiogroup" className="space-y-2.5">
          {OBJETIVOS.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={objetivo === o.id} onClick={() => setObjetivo(o.id)}
              className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border-[3px] px-4 text-left transition-colors ${objetivo === o.id ? "border-ink bg-card shadow-cartel" : "border-ink/10 bg-card hover:border-ink/30"}`}>
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-[3px] ${objetivo === o.id ? "border-pulse" : "border-ink/25"}`} aria-hidden="true">
                {objetivo === o.id && <span className="h-2.5 w-2.5 rounded-full bg-pulse" />}
              </span>
              <span>
                <span className="block text-lg font-bold leading-tight">{o.titulo}</span>
                <span className="block text-ink-soft">{o.texto}</span>
              </span>
            </button>
          ))}
        </div>
      </Pregunta>
    ),
    marca: (
      <Pregunta titulo="Tu marca" ayuda="Las piezas salen con tu logo y tus colores.">
        <div className="flex items-start gap-4">
          <label className="grid h-24 w-24 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-2xl border-[3px] border-dashed border-ink/25 bg-card text-center text-sm font-semibold text-ink-soft focus-within:border-pulse">
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => subirLogo(e.target.files?.[0])} aria-label="Subir logo" />
            {logo ? <img src={logo} alt="Tu logo" className="h-full w-full object-contain p-2" /> : "Subir logo"}
          </label>
          <div className="min-w-0">
            <p className="font-semibold">Colores (2 o 3)</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PALETA.map((c) => {
                const on = colores.includes(c);
                return (
                  <button key={c} type="button" aria-pressed={on} aria-label={`Color ${c}`}
                    onClick={() => setColores((cs) => on ? (cs.length > 2 ? cs.filter((x) => x !== c) : cs) : (cs.length < 3 ? [...cs, c] : [...cs.slice(1), c]))}
                    className={`h-12 w-12 rounded-full border-[3px] transition-transform ${on ? "scale-105 border-ink shadow-[2px_2px_0_var(--color-ink)]" : "border-ink/10"}`}
                    style={{ background: c }} />
                );
              })}
            </div>
          </div>
        </div>
      </Pregunta>
    ),
    clientes: (
      <Pregunta titulo="Tus clientes" ayuda={`Hasta ${maxSeg} grupos. Te decimos qué campaña prefiere cada uno.`}>
        <ul className="space-y-2.5">
          {segmentos.map((s, i) => (
            <li key={s.id} className="rounded-2xl bg-card p-2.5">
              <div className="flex gap-2">
                <input aria-label={`Grupo ${i + 1}`} name={`grupo-${i + 1}`} autoComplete="off" className={`${campo} min-h-12`} value={s.nombre} placeholder="Ej.: estudiantes…"
                  onChange={(e) => setSegmentos((ss) => ss.map((x) => x.id === s.id ? { ...x, nombre: e.target.value } : x))} />
                <button type="button" aria-label={`Quitar grupo ${i + 1}`} onClick={() => setSegmentos((ss) => ss.filter((x) => x.id !== s.id))}
                  className="min-h-12 min-w-12 rounded-2xl text-2xl text-ink-soft hover:bg-line">×</button>
              </div>
              {plan === "agencia" && (
                <label className="mt-1 flex items-center gap-3 px-1 text-ink-soft">
                  Peso
                  <input type="range" min={5} max={100} step={5} value={s.pct} className="h-12 flex-1 accent-pulse"
                    onChange={(e) => setSegmentos((ss) => ss.map((x) => x.id === s.id ? { ...x, pct: +e.target.value } : x))} />
                  <span className="w-12 text-right font-bold tabular-nums text-ink">
                    {Math.round((s.pct / (segmentos.reduce((a, b) => a + b.pct, 0) || 1)) * 100)}%
                  </span>
                </label>
              )}
            </li>
          ))}
        </ul>
        {segmentos.length < maxSeg && (
          <button type="button" className="mt-2.5 min-h-12 w-full rounded-2xl border-[3px] border-dashed border-ink/20 font-semibold text-ink-soft hover:border-ink/40 hover:text-ink"
            onClick={() => setSegmentos((ss) => [...ss, { id: `s${Date.now().toString(36)}`, nombre: "", peso: 0, pct: 30 }])}>
            + Agregar grupo de clientes
          </button>
        )}
      </Pregunta>
    ),
    brief: (
      <Pregunta para="campo-brief" titulo="Lo que pide tu cliente" ayuda="Objetivo, tono y lo que no se debe decir.">
        <textarea id="campo-brief" name="brief" rows={4} className={`${campo} py-3`} value={brief} onChange={(e) => setBrief(e.target.value)}
          placeholder="Subir ventas del desayuno sin bajar el precio…" autoFocus={avanzo} />
      </Pregunta>
    ),
    listo: (
      <div>
        <h2 className="text-2xl font-extrabold">Todo listo para la pelea</h2>
        <p className="text-ink-soft">Seis campañas pelean frente a compradores de {distrito.trim() || "tu barrio"}. Toma de 1 a 3 minutos.</p>
        <dl className="mt-3 divide-y-2 divide-ink/5 rounded-2xl bg-card px-4">
          <Fila t="Negocio" v={nombre} onCambiar={() => { setDesdeListo(true); ir("nombre"); }} />
          <Fila t="Vendes" v={[rubro, producto].filter(Boolean).join(": ")} onCambiar={() => { setDesdeListo(true); ir("que"); }} />
          <Fila t="Precio" v={precioOk} onCambiar={() => { setDesdeListo(true); ir("precio"); }} />
          <Fila t="Distrito" v={distrito} onCambiar={() => { setDesdeListo(true); ir("distrito"); }} />
          <Fila t="Quieres" v={objetivoTxt} onCambiar={() => { setDesdeListo(true); ir("objetivo"); }} />
          {conMarca && <Fila t="Marca" v={`${logo ? "Logo y " : ""}${colores.length} colores`} onCambiar={() => { setDesdeListo(true); ir("marca"); }} />}
          {conMarca && <Fila t="Clientes" v={segmentos.filter((s) => s.nombre.trim()).map((s) => s.nombre.trim()).join(", ") || "Sin grupos"} onCambiar={() => { setDesdeListo(true); ir("clientes"); }} />}
          {plan === "agencia" && <Fila t="Pedido" v={brief || "Sin pedido"} onCambiar={() => { setDesdeListo(true); ir("brief"); }} />}
        </dl>
      </div>
    ),
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh flex-1 items-center justify-center md:p-6">
        <main className="relative flex h-dvh w-full flex-col overflow-hidden bg-ink md:h-[min(880px,calc(100dvh-3rem))] md:max-w-[420px] md:rounded-[44px] md:border-[6px] md:border-ink md:shadow-[10px_10px_0_var(--color-pulse)]">
          {vista === "camara" ? (
            <Camara error={errorFoto} onFoto={elegirFoto} onEjemplo={cargarEjemplo}
              arriba={<div className="flex items-center justify-between gap-2"><span className="rounded-full bg-ink/70 pl-2 backdrop-blur"><Logo oscuro /></span>{planes}</div>} />
          ) : (
            <>
              <div className="pt-safe relative flex min-h-0 flex-1 flex-col px-3">
                <div className="flex items-center justify-between gap-2">
                  <button type="button" onClick={() => setVista("camara")}
                    className="flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full bg-white/10 px-3.5 text-sm font-semibold text-night-ink hover:bg-white/15">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" /><circle cx="12" cy="13" r="3.5" />
                    </svg>
                    <span className="max-[379px]:sr-only">Otra foto</span>
                  </button>
                  {planes}
                </div>
                {foto && <Cartel foto={foto} nombre={nombre} producto={producto} precio={precioOk} distrito={distrito} />}
              </div>

              <motion.form noValidate onSubmit={(e) => { e.preventDefault(); if (actual === "listo") empezar(); else siguiente(); }}
                initial={{ y: "100%" }} animate={{ y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 30, delay: 0.25 }}
                className="relative z-10 flex max-h-[66dvh] flex-col rounded-t-[28px] bg-paper text-ink shadow-[0_-6px_0_var(--color-pulse)]"
                aria-label="Datos de tu pedido">
                <div className="flex items-center gap-3 px-4 pt-3">
                  <button type="button" onClick={volver} aria-label={idx === 0 ? "Volver a la cámara" : "Volver al paso anterior"}
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-full hover:bg-ink/5">
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                      <path d="m15 5-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <div className="flex flex-1 gap-1.5" role="progressbar" aria-label="Avance del pedido" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(idx, total)}>
                    {Array.from({ length: total }, (_, i) => (
                      <span key={i} className={`h-2 flex-1 rounded-full transition-colors ${i < idx ? "bg-ink" : i === idx ? "bg-pulse" : "bg-ink/10"}`} />
                    ))}
                  </div>
                  <span className="w-12 text-right text-sm font-semibold tabular-nums text-ink-soft">{actual === "listo" ? "Listo" : `${idx + 1} de ${total}`}</span>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-2 pt-3">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={actual} initial={{ opacity: 0, x: atras ? -28 : 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: atras ? 28 : -28 }}
                      transition={{ duration: 0.18 }}>
                      {contenido[actual]}
                    </motion.div>
                  </AnimatePresence>
                </div>

                <div className="pb-safe px-5 pt-2">
                  {escuchando && (
                    <p aria-live="polite" className="mb-2 rounded-2xl bg-pulse-soft px-4 py-2 font-semibold text-pulse-deep">
                      Te escucho… dime qué vendes, a cuánto y en qué distrito.
                    </p>
                  )}
                  {!escuchando && nota && actual !== "listo" && (
                    <p className="mb-2 flex items-center gap-2 text-sm text-ink-soft">
                      <span className="line-clamp-1 flex-1">Tu nota: “{nota}”</span>
                      <button type="button" onClick={() => setNota("")} className="min-h-11 font-semibold text-ink underline underline-offset-4">Borrar</button>
                    </p>
                  )}
                  {errorEnvio && <p role="alert" className="mb-2 rounded-2xl bg-pulse-soft px-4 py-2 font-semibold text-pulse-deep">{errorEnvio}</p>}
                  <div className="flex gap-3">
                    {hayVoz && actual !== "listo" && (
                      <button type="button" onClick={dictar} aria-pressed={escuchando} aria-label={escuchando ? "Terminar de dictar" : "Cuéntamelo con tu voz"}
                        className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-[3px] border-ink transition-colors ${escuchando ? "bg-pulse text-white" : "bg-card text-ink"}`}>
                        <svg viewBox="0 0 24 24" className={`h-6 w-6 ${escuchando ? "beat" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                          <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
                        </svg>
                      </button>
                    )}
                    <button type="submit" disabled={enviando}
                      className={`flex min-h-14 flex-1 items-center justify-center gap-3 rounded-2xl border-[3px] border-ink font-display text-lg font-extrabold shadow-cartel transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)] disabled:opacity-95 ${actual === "listo" ? "bg-pulse text-white" : "bg-ink text-white"}`}>
                      {actual !== "listo" ? (desdeListo ? "Guardar" : "Siguiente")
                        : enviando ? <><LineaPulso className="h-6 w-14 text-white" />{foto?.limpiando ? "Terminando de limpiar la foto…" : "Preparando la pelea…"}</>
                        : errorEnvio ? "Intentar otra vez" : "Empezar la pelea"}
                    </button>
                  </div>
                </div>
              </motion.form>
            </>
          )}
        </main>
      </div>
    </MotionConfig>
  );
}

/** El cartel que se arma mientras respondes: la foto pegada como sticker, el producto y el precio. */
function Cartel({ foto, nombre, producto, precio, distrito }: { foto: Foto; nombre: string; producto: string; precio: string; distrito: string }) {
  const firma = [nombre.trim(), distrito.trim()].filter(Boolean).join(", ");
  return (
    <div className="relative flex min-h-0 flex-1 flex-col items-center px-4 pb-4 pt-3">
      <motion.div key={foto.vista} className="relative flex min-h-24 w-full flex-1 items-center justify-center"
        initial={{ scale: 1.6, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: -4, opacity: 1 }}
        transition={{ type: "spring", stiffness: 420, damping: 17 }}>
        <img src={foto.vista} alt={producto ? `Foto de ${producto}` : "Foto de tu producto"}
          className={foto.recortada ? "sticker h-full max-w-[78%] object-contain" : "aspect-square h-full max-w-[78%] rounded-2xl border-[6px] border-white object-cover shadow-[6px_7px_0_var(--color-pulse)]"} />
        {foto.limpiando && (
          <motion.span aria-hidden="true" className="absolute inset-x-[15%] h-1 rounded-full bg-sol motion-reduce:hidden shadow-[0_0_16px_var(--color-sol)]"
            animate={{ top: ["8%", "92%", "8%"] }} transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }} />
        )}
      </motion.div>

      {precio && (
        <motion.p key={precio} initial={{ scale: 0.6, rotate: 0 }} animate={{ scale: 1, rotate: 7 }} transition={{ type: "spring", stiffness: 500, damping: 15 }}
          className="font-poster absolute right-4 top-6 border-[3px] border-ink bg-sol px-3 pb-1 pt-2 text-[2.6rem] text-ink shadow-[4px_4px_0_var(--color-pulse)]">
          {precio}
        </motion.p>
      )}

      <div className="mt-2 w-full shrink-0 text-center [@media(max-height:640px)]:hidden" aria-live="polite">
        {foto.limpiando ? (
          <div className="mx-auto flex w-fit items-center gap-2 rounded-full bg-white/10 px-4 py-2 font-semibold text-night-ink">
            <LineaPulso className="h-5 w-12 text-sol" />
            Limpiando el fondo… {Math.round(foto.progreso * 100)}%
          </div>
        ) : producto.trim() ? (
          <>
            <p className="font-poster truncate pt-1 text-[2.2rem] uppercase text-white" style={{ lineHeight: 1.08 }}>{producto}</p>
            {firma && <p className="mt-1 truncate font-semibold text-night-soft [@media(max-height:780px)]:hidden">{firma}</p>}
          </>
        ) : (
          <p className="font-semibold text-night-soft">{foto.recortada ? "Foto lista, fondo limpio" : "Foto lista, usaremos tu foto completa"}</p>
        )}
      </div>
    </div>
  );
}

function Pregunta({ para, titulo, ayuda, children }: { para?: string; titulo: string; ayuda: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="text-2xl font-extrabold leading-tight">{para ? <label htmlFor={para}>{titulo}</label> : titulo}</legend>
      <p className="mb-3 text-ink-soft">{ayuda}</p>
      {children}
    </fieldset>
  );
}

function Fila({ t, v, onCambiar }: { t: string; v: string; onCambiar: () => void }) {
  return (
    <div className="flex items-center gap-3 py-1.5">
      <dt className="w-20 shrink-0 text-sm text-ink-soft">{t}</dt>
      <dd className="line-clamp-2 min-w-0 flex-1 font-semibold">{v}</dd>
      <button type="button" onClick={onCambiar} aria-label={`Cambiar ${t.toLowerCase()}`}
        className="min-h-11 shrink-0 px-1 text-sm font-semibold text-pulse-deep underline underline-offset-4">Cambiar</button>
    </div>
  );
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={activo} onClick={onClick}
      className={`min-h-12 rounded-full border-[3px] px-4 text-[17px] font-semibold transition-colors ${activo ? "border-ink bg-ink text-white" : "border-ink/10 bg-card text-ink hover:border-ink/30"}`}>
      {children}
    </button>
  );
}
