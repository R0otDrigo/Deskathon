"use client";
/* eslint-disable @next/next/no-img-element -- fotos en data URL y PNG de la API: next/image no aporta aquí */

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import type { Pelea } from "@/lib/types";
import { Aviso, Esqueleto, LineaPulso, Logo } from "@/components/ui";
import { MapaCalor } from "@/components/MapaCalor";
import { ESTILOS } from "@/components/guerra/estado";
import "./resultado.css";

const LETRAS = "ABCDEFGHIJ";

export default function Resultado({ id, embed = false }: { id: string; embed?: boolean }) {
  const [pelea, setPelea] = useState<Pelea | null>(null);
  const [fallo, setFallo] = useState<"no-existe" | "red" | null>(null);
  const [intento, setIntento] = useState(0);
  const post = useRef<File | null>(null);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    let vivo = true;
    fetch(`/api/peleas/${id}`, { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 404) throw new Error("no-existe");
        if (!r.ok) throw new Error("red");
        const p: Pelea = await r.json();
        if (vivo) { setPelea(p); setFallo(null); }
      })
      .catch((e: Error) => vivo && setFallo(e.message === "no-existe" ? "no-existe" : "red"));
    // Dejamos el post listo para compartirlo como archivo (el botón debe responder al toque).
    fetch(`/api/peleas/${id}/pieza/post`).then((r) => (r.ok ? r.blob() : null))
      .then((b) => { if (b) post.current = new File([b], "post.png", { type: "image/png" }); }).catch(() => {});
    return () => { vivo = false; };
  }, [id, intento]);

  const compartir = useCallback(async () => {
    const link = `${location.origin}/resultado/${id}`;
    const texto = `${pelea?.negocio.nombre ?? "Mi negocio"}: ${pelea?.campanas.find((c) => c.id === pelea.ganadora)?.titular ?? "mi nueva campaña"}. Míralo aquí: ${link}`;
    const datos = { text: texto, ...(post.current ? { files: [post.current] } : {}) };
    if (navigator.share && (!post.current || navigator.canShare?.(datos))) {
      try { await navigator.share(datos); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
  }, [id, pelea]);

  async function copiar(t: string) {
    try { await navigator.clipboard.writeText(t); setAviso("Textos copiados. Ya puedes pegarlos en tu publicación."); } catch { setAviso("No pudimos copiar. Abre “Texto para tu publicación” y mantén presionado el texto."); }
    setTimeout(() => setAviso(""), 3000);
  }

  if (fallo === "no-existe") {
    return <Marco embed={embed}><Aviso titulo="No encontramos esta campaña" texto="Puede que el link esté incompleto. Si quieres, armamos una nueva en un par de minutos." accion="Crear una campaña" href="/" /></Marco>;
  }
  if (fallo === "red") {
    return <Marco embed={embed}><Aviso titulo="No pudimos cargar tu campaña" texto="Revisa tu conexión a internet y prueba otra vez. Tu campaña sigue guardada." accion="Probar otra vez" onAccion={() => setIntento((n) => n + 1)} /></Marco>;
  }
  if (!pelea) return <Marco embed={embed}><Cargando /></Marco>;
  if (pelea.estado !== "lista" || !pelea.ganadora) {
    const fallida = pelea.estado === "fallida";
    return (
      <Marco embed={embed}>
        <Aviso titulo={fallida ? "La pelea se detuvo antes de terminar" : "Tu campaña todavía está peleando"}
          texto={fallida ? "Entra al Cuarto de Guerra para intentarlo de nuevo desde donde se quedó." : "Falta poco. Mira cómo van las campañas en el Cuarto de Guerra."}
          accion="Ir al Cuarto de Guerra" href={`/pelea/${id}`} />
      </Marco>
    );
  }

  const ids = pelea.campanas.map((c) => c.id).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const letra = (c: string) => LETRAS[ids.indexOf(c)] ?? "?";
  const porId = Object.fromEntries(pelea.campanas.map((c) => [c.id, c]));
  const g = porId[pelea.ganadora];
  const n = pelea.negocio;
  const img = (f: string) => `/api/peleas/${id}/pieza/${f}`;
  const duelosG = pelea.votos.filter((v) => v.a === g.id || v.b === g.id);
  const ganados = duelosG.filter((v) => v.ganadora === g.id).length;
  const compradores = pelea.plan === "agencia" && pelea.enjambre?.length ? pelea.enjambre.reduce((a, e) => a + e.votos, 0) : pelea.jurados.length;
  // Lo último que dijo cada jurado (la final pesa más que la primera ronda).
  const dichos = pelea.jurados.map((j) => {
    const vs = pelea.votos.filter((v) => v.jurado === j.id).sort((a, b) => b.ronda - a.ronda);
    return { j, v: vs.find((v) => v.ganadora === g.id) ?? vs[0] };
  }).filter((x) => x.v).sort((a, b) => Number(b.v!.ganadora === g.id) - Number(a.v!.ganadora === g.id));
  const segNombre = (s: string) => pelea.segmentos?.find((x) => x.id === s)?.nombre ?? s;
  const textoPost = `${g.titular}\n\n${g.copy}\n\n${g.cta}. ${n.precio}. ${n.nombre}, ${n.distrito}`;
  const r = pelea.reporte;
  const porSeg = Object.entries(pelea.ganadoraPorSegmento ?? {});

  return (
    <Marco embed={embed}>
      {/* La ganadora, como cartel */}
      <section aria-labelledby="t-ganadora" className="relative rounded-[28px] bg-ink p-5 pt-6 text-paper shadow-[6px_6px_0_var(--color-pulse)] sm:p-8">
        <p className="inline-flex items-center gap-2 rounded-full bg-[#14804a] px-3 py-1 text-sm font-semibold text-white">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path d="m5 12 5 5 9-10" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Lista para publicar
        </p>
        <span className="font-poster absolute -top-4 right-4 grid h-20 w-20 rotate-[10deg] place-items-center rounded-full bg-sol px-1 text-center text-2xl leading-none text-ink shadow-cartel sm:right-8 sm:h-24 sm:w-24 sm:text-3xl"
          aria-label={`Precio: ${n.precio}`}>
          {n.precio}
        </span>
        <h1 id="t-ganadora" className="font-poster mt-4 text-balance text-[3.1rem] text-sol sm:text-7xl">{g.titular}</h1>
        <div className="mt-5 flex items-end gap-4">
          <p className="font-poster text-6xl leading-none tabular-nums text-pulse">{Math.round(g.elo)}</p>
          <p className="pb-0.5 text-[15px] leading-snug text-paper/90">
            de puntaje. Ganó {ganados} de {duelosG.length} duelos frente a {compradores} compradores de {n.distrito}.
          </p>
        </div>
        <LineaPulso vivo={false} className="mt-3 h-6 w-full text-pulse" />
      </section>

      <Carrusel g={g} n={n} img={img} />

      {/* Secundarios */}
      <nav aria-label="Más acciones" className="mt-2 grid grid-cols-4 gap-2">
        <Secundario href={`/api/peleas/${id}/volante`} nuevaPestana etiqueta="Imprimir volante"
          icono={<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z" strokeLinejoin="round" />} />
        <Secundario onClick={() => copiar(textoPost)} etiqueta="Copiar textos"
          icono={<><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>} />
        <Secundario href={`/api/peleas/${id}/reporte`} nuevaPestana etiqueta="Descargar reporte"
          icono={<path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6" strokeLinejoin="round" />} />
        <Secundario href={`/pelea/${id}${embed ? "?embed=1" : ""}`} etiqueta="Ver la pelea otra vez"
          icono={<path d="M3 12h4l2-5 4 10 2-5h6" strokeLinecap="round" strokeLinejoin="round" />} />
      </nav>

      {/* Reporte */}
      <section aria-labelledby="t-reporte" className="mt-8">
        <h2 id="t-reporte" className="text-2xl font-bold">Por qué ganó</h2>
        <LeerMas texto={r?.porQueGano ?? g.concepto} />
        <p className="text-sm text-ink-soft">Estilo {ESTILOS[g.estilo]?.toLowerCase() ?? g.estilo}, de {g.creativo}.</p>

        <div className="mt-4 flex items-start gap-3 rounded-2xl bg-sol p-4 text-ink">
          <svg viewBox="0 0 24 24" className="mt-0.5 h-7 w-7 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" strokeLinecap="round" /></svg>
          <div>
            <h3 className="font-display text-lg font-bold">Cuándo publicar</h3>
            <LeerMas texto={r?.cuandoPublicar ?? "Publica en la mañana, cuando tus clientes salen de casa."} chico />
          </div>
        </div>

        <h3 className="mt-7 text-lg font-bold">Qué dijo cada jurado</h3>
        <ul className="carrusel -mx-5 mt-2 flex gap-3 overflow-x-auto px-5 pb-2" aria-label="Opiniones del jurado, desliza para ver más">
          {dichos.map(({ j, v }) => (
            <li key={j.id} className="flex w-[78%] max-w-[300px] shrink-0 flex-col rounded-2xl bg-card p-4 ring-1 ring-line">
              <p className="text-[16px] leading-snug text-ink">“{v!.razon}”</p>
              <div className="mt-auto flex items-center gap-2.5 pt-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full font-display font-bold text-white" style={{ background: j.color }} aria-hidden="true">{j.nombre[0]}</span>
                <p className="min-w-0 text-sm leading-tight">
                  <strong className="block truncate">{j.nombre}, {j.edad}</strong>
                  <span className="text-ink-soft">{v!.ganadora === g.id ? `de ${j.distrito}` : `Prefería la ${letra(v!.ganadora)}`}</span>
                </p>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-5 divide-y divide-line border-y border-line">
          <Plegable titulo="Texto para tu publicación" resumen={g.titular}>
            <p className="whitespace-pre-line text-ink">{textoPost}</p>
            <button type="button" onClick={() => copiar(textoPost)} className="mt-3 min-h-12 rounded-full bg-ink px-5 font-semibold text-white">Copiar textos</button>
          </Plegable>

          {r?.porQuePerdieron?.length ? (
            <Plegable titulo="Por qué perdieron las otras" resumen={`Qué les faltó a las otras ${r.porQuePerdieron.length} campañas.`}>
              <ul className="space-y-3">
                {r.porQuePerdieron.map((p) => {
                  const fuera = porId[p.campana]?.estado === "eliminada";
                  return (
                    <li key={p.campana} className="flex gap-3">
                      <span className="font-poster grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-line text-xl text-ink-soft">{letra(p.campana)}</span>
                      <div className="min-w-0">
                        <p className={`font-semibold ${fuera ? "text-ink-soft line-through decoration-off" : "text-ink"}`}>
                          {porId[p.campana]?.titular}
                          {!fuera && <span className="ml-2 rounded-full bg-pulse-soft px-2 py-0.5 text-xs font-semibold text-pulse-deep">Finalista</span>}
                        </p>
                        <p className="text-ink-soft">{p.motivo}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Plegable>
          ) : null}

          {porSeg.length > 0 && pelea.plan !== "agencia" && (
            <Plegable titulo="Ganadora por grupo de clientes" resumen={`${porSeg.length} grupos de clientes comparados.`}>
              <ul className="divide-y divide-line">
                {porSeg.map(([s, c]) => (
                  <li key={s} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="font-medium">{segNombre(s)}</span>
                    <span className="min-w-0 text-right text-ink-soft"><strong className="font-poster text-lg text-pulse">{letra(c)}</strong> {porId[c]?.titular}</span>
                  </li>
                ))}
              </ul>
            </Plegable>
          )}

          {pelea.plan === "agencia" && pelea.enjambre?.length ? (
            <Plegable titulo="Qué prefiere cada grupo" resumen={`${compradores} votos, grupo por grupo.`}>
              <MapaCalor celdas={pelea.enjambre} segmentos={pelea.segmentos} campanas={porId} letra={letra} />
              {porSeg.length > 0 && (
                <ul className="mt-3 divide-y divide-line">
                  {porSeg.map(([sg, c]) => (
                    <li key={sg} className="flex items-center justify-between gap-3 py-2">
                      <span className="font-medium">{segNombre(sg)}</span>
                      <span className="min-w-0 text-right text-ink-soft"><strong className="font-poster text-lg text-pulse">{letra(c)}</strong> {porId[c]?.titular}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-sm text-ink-soft">Es una prueba previa con compradores simulados, como un focus group rápido. No es una predicción de ventas.</p>
            </Plegable>
          ) : null}

          {r?.riesgos?.length ? (
            <Plegable titulo="Ojo con esto" resumen={r.riesgos[0]}>
              <ul className="list-disc space-y-1 pl-5 text-ink">{r.riesgos.map((x) => <li key={x}>{x}</li>)}</ul>
            </Plegable>
          ) : null}
        </div>
      </section>


      <p role="status" className={`fixed inset-x-4 bottom-28 z-50 mx-auto max-w-md rounded-2xl bg-ink px-4 py-3 text-center text-sm font-medium text-white shadow-cartel ${aviso ? "" : "sr-only"}`}>{aviso}</p>

      {/* Acciones principales, en la zona del pulgar */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 px-4 pt-3 backdrop-blur">
        <div className="mx-auto grid max-w-xl grid-cols-[1.25fr_1fr] gap-2.5">
          <a href={`/api/peleas/${id}/zip`} download className="flex min-h-14 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-pulse px-3 font-display text-base font-bold min-[380px]:text-lg text-white shadow-cartel hover:bg-pulse-deep active:translate-x-0.5 active:translate-y-0.5 active:shadow-none">
            <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Descargar todo
          </a>
          <button type="button" onClick={compartir} aria-label="Compartir por WhatsApp"
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#14804a] px-3 font-semibold text-white hover:bg-[#106b3d]">
            <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.1-4.7-4-4.8-4.2-.1-.2-1.2-1.6-1.2-3s.8-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.3.5-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.3z" /></svg>
            WhatsApp
          </button>
        </div>
      </div>
    </Marco>
  );
}

// ---------------- Carrusel de piezas ----------------

function Carrusel({ g, n, img }: { g: Pelea["campanas"][number]; n: Pelea["negocio"]; img: (f: string) => string }) {
  const ref = useRef<HTMLUListElement>(null);
  const [actual, setActual] = useState(0);
  const nombres = ["Post en el feed", "Historia o estado", "Banner para portada", "Volante para imprimir"];

  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    const centro = el.scrollLeft + el.clientWidth / 2;
    let mejor = 0, dist = Infinity;
    [...el.children].forEach((c, i) => {
      const h = c as HTMLElement;
      const d = Math.abs(h.offsetLeft + h.offsetWidth / 2 - centro);
      if (d < dist) { dist = d; mejor = i; }
    });
    setActual(mejor);
  };
  const ir = (i: number) => {
    const h = ref.current?.children[i] as HTMLElement | undefined;
    h?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", inline: "center", block: "nearest" });
  };

  return (
    <section aria-label="Tus piezas" aria-roledescription="carrusel" className="mt-7">
      <ul ref={ref} onScroll={onScroll} className="carrusel -mx-5 flex items-center gap-5 overflow-x-auto px-[11%] py-3">
        <Diapo nombre={nombres[0]} i={0}>
          <Celular>
            <div className="flex items-center gap-2 px-3 py-2">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-pulse text-xs font-bold text-white" aria-hidden="true">{n.nombre[0]}</span>
              <span className="truncate text-[13px] font-semibold text-ink">{n.nombre}</span>
            </div>
            <img src={img("post")} width={1080} height={1080} fetchPriority="high" alt={`Post cuadrado: ${g.titular}, ${n.producto} a ${n.precio}`} className="aspect-square w-full bg-paper object-cover" />
            <div className="flex gap-3 px-3 pt-2 text-ink" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 5h16v11H8l-4 4z" strokeLinejoin="round" /></svg>
            </div>
            <p className="line-clamp-4 px-3 pb-3 pt-1 text-[12px] leading-snug text-ink"><strong>{n.nombre}</strong> {g.copy}</p>
          </Celular>
        </Diapo>
        <Diapo nombre={nombres[1]} i={1}>
          <Celular lleno>
            <img src={img("historia")} width={1080} height={1920} loading="lazy" alt={`Historia vertical: ${g.titular}, ${n.producto} a ${n.precio}`} className="h-full w-full bg-paper object-cover" />
          </Celular>
        </Diapo>
        <Diapo nombre={nombres[2]} i={2} ancho>
          <div className="w-full overflow-hidden rounded-2xl bg-card ring-1 ring-line">
            <div className="flex items-center gap-1.5 px-3 py-2" aria-hidden="true">
              {[0, 1, 2].map((k) => <span key={k} className="h-2 w-2 rounded-full bg-line" />)}
            </div>
            <img src={img("banner")} width={1200} height={628} loading="lazy" alt={`Banner horizontal: ${g.titular}`} className="aspect-[1200/628] w-full bg-paper object-cover" />
          </div>
        </Diapo>
        <Diapo nombre={nombres[3]} i={3}>
          <div className="relative w-full max-w-[230px] rotate-[1.5deg] bg-white p-2 shadow-cartel">
            <span className="cinta absolute -top-3 left-1/2 h-6 w-20 -translate-x-1/2 rotate-[-4deg]" aria-hidden="true" />
            <img src={img("volante")} width={1748} height={2480} loading="lazy" alt={`Volante para imprimir: ${g.titular}`} className="aspect-[148/210] w-full object-cover" />
          </div>
        </Diapo>
      </ul>
      <div className="flex items-center justify-center gap-1" role="group" aria-label="Elegir pieza">
        {nombres.map((x, i) => (
          <button key={x} type="button" onClick={() => ir(i)} aria-label={`Ver ${x.toLowerCase()}`} aria-current={actual === i ? "true" : undefined}
            className="grid h-12 w-12 place-items-center rounded-full">
            <span className={`block h-2.5 rounded-full transition-[width,background-color] ${actual === i ? "w-7 bg-pulse" : "w-2.5 bg-ink/25"}`} aria-hidden="true" />
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">{nombres[actual]}, {actual + 1} de {nombres.length}</p>
    </section>
  );
}

function Diapo({ nombre, i, ancho = false, children }: { nombre: string; i: number; ancho?: boolean; children: React.ReactNode }) {
  return (
    <li aria-roledescription="pieza" aria-label={`${nombre}, ${i + 1} de 4`}
      className={`flex shrink-0 flex-col items-center ${ancho ? "w-[88%] max-w-[420px]" : "w-[78%] max-w-[250px]"}`}>
      {children}
      <p className="mt-3 text-sm font-semibold text-ink-soft">{nombre}</p>
    </li>
  );
}

function Celular({ lleno = false, children }: { lleno?: boolean; children: React.ReactNode }) {
  return (
    <div className="relative w-full max-w-[214px] rounded-[32px] bg-ink p-2 shadow-cartel">
      <span className="absolute left-1/2 top-3 z-10 h-4 w-14 -translate-x-1/2 rounded-full bg-ink" aria-hidden="true" />
      <div className={`aspect-[9/19] overflow-hidden rounded-[25px] bg-white ${lleno ? "" : "pt-6"}`}>{children}</div>
    </div>
  );
}

// ---------------- Piezas pequeñas ----------------

function Secundario({ etiqueta, icono, href, nuevaPestana = false, onClick }: {
  etiqueta: string; icono: React.ReactNode; href?: string; nuevaPestana?: boolean; onClick?: () => void;
}) {
  const cls = "flex min-h-[76px] flex-col items-center justify-start gap-1.5 rounded-2xl px-1 pt-2 text-center text-[13px] font-semibold leading-tight text-ink hover:bg-card";
  const cont = (
    <>
      <span className="grid h-11 w-11 place-items-center rounded-full bg-card ring-1 ring-line">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{icono}</svg>
      </span>
      {etiqueta}
    </>
  );
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{cont}</button>;
  if (nuevaPestana) return <a href={href} target="_blank" rel="noreferrer" className={cls}>{cont}</a>;
  return <Link href={href!} className={cls}>{cont}</Link>;
}

function LeerMas({ texto, chico = false }: { texto: string; chico?: boolean }) {
  const [todo, setTodo] = useState(false);
  return (
    <div className={chico ? "" : "mt-2"}>
      <p className={`leading-snug text-ink ${chico ? "" : "text-[17px]"} ${todo ? "" : chico ? "line-clamp-3" : "line-clamp-2"}`}>{texto}</p>
      {texto.length > (chico ? 120 : 90) && (
        <button type="button" aria-expanded={todo} onClick={() => setTodo((t) => !t)} className={`min-h-12 text-sm font-semibold underline underline-offset-4 ${chico ? "text-ink" : "text-pulse-deep"}`}>
          {todo ? "Leer menos" : "Leer todo"}
        </button>
      )}
    </div>
  );
}

function Plegable({ titulo, resumen, children }: { titulo: string; resumen: string; children: React.ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  const idc = useId();
  return (
    <div>
      <button type="button" aria-expanded={abierto} aria-controls={idc} onClick={() => setAbierto((a) => !a)}
        className="flex min-h-16 w-full items-center gap-3 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold">{titulo}</span>
          {!abierto && <span className="block truncate text-sm text-ink-soft">{resumen}</span>}
        </span>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-card ring-1 ring-line transition-transform ${abierto ? "rotate-180" : ""}`} aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      </button>
      <div id={idc} role="region" aria-label={titulo} className="plegable" data-abierto={abierto} inert={!abierto}>
        <div><div className="pb-4">{children}</div></div>
      </div>
    </div>
  );
}

function Marco({ children, embed }: { children: React.ReactNode; embed: boolean }) {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 overflow-x-clip px-5 pb-28 pt-safe">
      {!embed && <header className="mb-6 flex items-center justify-between">
        <Logo />
        <Link href="/" className="min-h-12 content-center rounded-xl px-2 text-sm font-semibold text-ink-soft hover:text-ink">Nueva campaña</Link>
      </header>}
      {children}
    </main>
  );
}

function Cargando() {
  return (
    <div aria-label="Cargando tu campaña" className="space-y-6">
      <Esqueleto className="h-64 w-full rounded-[28px]" />
      <div className="flex justify-center gap-5 overflow-hidden">
        <Esqueleto className="aspect-[9/19] w-[60%] max-w-[214px] shrink-0 rounded-[32px]" />
      </div>
      <Esqueleto className="h-14 w-full" />
    </div>
  );
}
