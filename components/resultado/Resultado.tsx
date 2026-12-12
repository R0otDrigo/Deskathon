"use client";
/* eslint-disable @next/next/no-img-element -- fotos en data URL y PNG de la API: next/image no aporta aquí */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Pelea } from "@/lib/types";
import { Aviso, Esqueleto, LineaPulso, Logo } from "@/components/ui";
import { MapaCalor } from "@/components/MapaCalor";
import { ESTILOS } from "@/components/guerra/estado";

const LETRAS = "ABCDEFGHIJ";

export default function Resultado({ id }: { id: string }) {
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
    try { await navigator.clipboard.writeText(t); setAviso("Texto copiado"); } catch { setAviso("No pudimos copiar. Mantén presionado el texto para copiarlo."); }
    setTimeout(() => setAviso(""), 2500);
  }

  if (fallo === "no-existe") {
    return <Marco><Aviso titulo="No encontramos esta campaña" texto="Puede que el link esté incompleto. Si quieres, armamos una nueva en un par de minutos." accion="Crear una campaña" href="/" /></Marco>;
  }
  if (fallo === "red") {
    return <Marco><Aviso titulo="No pudimos cargar tu campaña" texto="Revisa tu conexión a internet y prueba otra vez. Tu campaña sigue guardada." accion="Probar otra vez" onAccion={() => setIntento((n) => n + 1)} /></Marco>;
  }
  if (!pelea) return <Marco><Cargando /></Marco>;
  if (pelea.estado !== "lista" || !pelea.ganadora) {
    const fallida = pelea.estado === "fallida";
    return (
      <Marco>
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
  const votosGanadora = pelea.votos.filter((v) => v.ganadora === g.id);
  // Lo último que dijo cada jurado (la final pesa más que la primera ronda).
  const dichos = pelea.jurados.map((j) => {
    const vs = pelea.votos.filter((v) => v.jurado === j.id).sort((a, b) => b.ronda - a.ronda);
    return { j, v: vs.find((v) => v.ganadora === g.id) ?? vs[0] };
  }).filter((x) => x.v);
  const segNombre = (s: string) => pelea.segmentos?.find((x) => x.id === s)?.nombre ?? s;
  const textoPost = `${g.titular}\n\n${g.copy}\n\n${g.cta} · ${n.precio} · ${n.nombre}, ${n.distrito}`;

  return (
    <Marco>
      <section className="text-center sm:text-left">
        <p className="inline-flex items-center gap-2 rounded-full bg-ok-soft px-3 py-1 text-sm font-semibold text-ok">
          <span aria-hidden="true">✓</span> Lista para publicar
        </p>
        <h1 className="mt-3 text-[2rem] font-extrabold leading-[1.08] sm:text-5xl">“{g.titular}”</h1>
        <p className="mt-3 text-lg text-ink-soft">
          La campaña de {n.nombre} que ganó la pelea con <strong className="text-ink">{Math.round(g.elo)} de puntaje</strong>, frente a {pelea.jurados.length} compradores de {n.distrito}.
        </p>
      </section>

      {/* Maquetas */}
      <section aria-label="Tus piezas" className="-mx-5 mt-8 flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
        <Celular etiqueta="Post en el feed">
          <div className="flex items-center gap-2 px-3 py-2">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-pulse text-xs font-bold text-white">{n.nombre[0]}</span>
            <span className="truncate text-[13px] font-semibold">{n.nombre}</span>
          </div>
          <img src={img("post")} alt={`Post cuadrado: ${g.titular}, ${n.producto} a ${n.precio}`} className="aspect-square w-full bg-paper object-cover" />
          <div className="flex gap-3 px-3 pt-2 text-ink" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 5h16v11H8l-4 4z" strokeLinejoin="round" /></svg>
          </div>
          <p className="line-clamp-4 px-3 pb-3 pt-1 text-[12px] leading-snug"><strong>{n.nombre}</strong> {g.copy}</p>
        </Celular>
        <Celular etiqueta="Historia o estado de WhatsApp" lleno>
          <img src={img("historia")} alt={`Historia vertical: ${g.titular}, ${n.producto} a ${n.precio}`} className="h-full w-full bg-paper object-cover" />
        </Celular>
        <figure className="flex w-[78%] shrink-0 snap-center flex-col items-center sm:w-auto">
          <div className="w-full max-w-[250px] rotate-[1.5deg] bg-white p-2 shadow-[0_20px_40px_-18px_rgb(34_27_46/0.45)]">
            <img src={img("volante")} alt={`Volante para imprimir: ${g.titular}`} className="aspect-[148/210] w-full object-cover" />
          </div>
          <figcaption className="mt-4 text-sm font-medium text-ink-soft">Volante A5 para imprimir</figcaption>
        </figure>
      </section>
      <figure className="mx-auto mt-4 max-w-2xl">
        <img src={img("banner")} alt={`Banner horizontal: ${g.titular}`} className="aspect-[1200/628] w-full rounded-2xl bg-card object-cover shadow-soft" />
        <figcaption className="mt-2 text-center text-sm font-medium text-ink-soft">Banner para portada o Marketplace</figcaption>
      </figure>

      {/* Acciones */}
      <section aria-label="Qué hacer ahora" className="mt-8 space-y-3">
        <a href={`/api/peleas/${id}/zip`} download className="flex min-h-14 items-center justify-center gap-3 rounded-2xl bg-pulse font-display text-lg font-bold text-white shadow-lift hover:bg-pulse-deep">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Descargar todo
        </a>
        <button type="button" onClick={compartir} className="flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl bg-[#1f9e55] font-semibold text-white hover:bg-[#178a49]">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.1-4.7-4-4.8-4.2-.1-.2-1.2-1.6-1.2-3s.8-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.3.5-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.3z" /></svg>
          Compartir por WhatsApp
        </button>
        <div className="grid grid-cols-2 gap-3">
          <a href={`/api/peleas/${id}/volante`} target="_blank" rel="noreferrer" className="flex min-h-12 items-center justify-center rounded-2xl border-2 border-line bg-card px-2 text-center font-semibold hover:border-ink/30">Imprimir volante</a>
          <Link href={`/pelea/${id}`} className="flex min-h-12 items-center justify-center rounded-2xl border-2 border-line bg-card px-2 text-center font-semibold hover:border-ink/30">Ver la pelea otra vez</Link>
        </div>
      </section>

      {/* Texto listo */}
      <section className="mt-8 rounded-3xl bg-card p-5 shadow-soft">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Texto para tu publicación</h2>
          <button type="button" onClick={() => copiar(textoPost)} className="min-h-11 shrink-0 rounded-full bg-ink px-4 text-sm font-semibold text-white">Copiar</button>
        </div>
        <p className="mt-3 whitespace-pre-line text-ink">{textoPost}</p>
        <p role="status" className="mt-2 h-5 text-sm font-medium text-ok">{aviso}</p>
      </section>

      {/* Reporte */}
      <section aria-labelledby="t-reporte" className="mt-10">
        <div className="flex items-end justify-between gap-3">
          <h2 id="t-reporte" className="text-2xl font-bold">Por qué ganó</h2>
          <a href={`/api/peleas/${id}/reporte`} target="_blank" rel="noreferrer" className="min-h-11 shrink-0 content-center text-sm font-semibold text-pulse-deep underline underline-offset-4">Descargar reporte</a>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Tarjeta titulo="La ganadora" acento>
            <p className="text-ink">{pelea.reporte?.porQueGano ?? g.concepto}</p>
            <p className="mt-3 text-sm text-ink-soft">
              Estilo {ESTILOS[g.estilo]?.toLowerCase() ?? g.estilo}, de {g.creativo}. Ganó {votosGanadora.length} de {pelea.votos.filter((v) => v.a === g.id || v.b === g.id).length} duelos.
            </p>
          </Tarjeta>
          <Tarjeta titulo="Cuándo publicar">
            <p className="flex gap-3 text-ink">
              <LineaPulso vivo={false} className="mt-1 h-5 w-10 shrink-0 text-pulse" />
              {pelea.reporte?.cuandoPublicar ?? "Publica en la mañana, cuando tus clientes salen de casa."}
            </p>
          </Tarjeta>
          <Tarjeta titulo="Qué dijo cada jurado" ancho>
            <ul className="space-y-3">
              {dichos.map(({ j, v }) => (
                <li key={j.id} className="flex gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full font-display font-bold text-white" style={{ background: j.color }} aria-hidden="true">{j.nombre[0]}</span>
                  <div className="min-w-0">
                    <p className="text-sm"><strong>{j.nombre}</strong>, {j.edad}, {j.distrito}{v!.ganadora !== g.id && <span className="text-ink-soft"> (prefería la {letra(v!.ganadora)})</span>}</p>
                    <p className="text-ink">“{v!.razon}”</p>
                    <p className="text-sm text-ink-soft">Prueba: {v!.evidencia}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Tarjeta>
          {pelea.reporte?.porQuePerdieron?.length ? (
            <Tarjeta titulo="Por qué perdieron las otras" ancho>
              <ul className="space-y-3">
                {pelea.reporte.porQuePerdieron.map((p) => (
                  <li key={p.campana} className="flex gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-line font-display font-bold text-ink-soft">{letra(p.campana)}</span>
                    <div className="min-w-0">
                      <p className="font-semibold text-ink-soft line-through decoration-off">{porId[p.campana]?.titular}</p>
                      <p className="text-ink">{p.motivo}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          ) : null}
          {pelea.ganadoraPorSegmento && Object.keys(pelea.ganadoraPorSegmento).length > 0 && (
            <Tarjeta titulo="Ganadora por grupo de clientes" ancho>
              <ul className="divide-y divide-line">
                {Object.entries(pelea.ganadoraPorSegmento).map(([s, c]) => (
                  <li key={s} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="font-medium">{segNombre(s)}</span>
                    <span className="min-w-0 truncate text-right text-ink-soft"><strong className="text-pulse">{letra(c)}</strong> {porId[c]?.titular}</span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}
          {pelea.plan === "agencia" && pelea.enjambre?.length ? (
            <Tarjeta titulo="Qué prefiere cada grupo" ancho>
              <MapaCalor celdas={pelea.enjambre} segmentos={pelea.segmentos} campanas={porId} letra={letra} />
              <p className="mt-2 text-sm text-ink-soft">Es una prueba previa con compradores simulados, como un focus group rápido. No es una predicción de ventas.</p>
            </Tarjeta>
          ) : null}
          {pelea.reporte?.riesgos?.length ? (
            <Tarjeta titulo="Ojo con esto" ancho>
              <ul className="list-disc space-y-1 pl-5 text-ink">{pelea.reporte.riesgos.map((r) => <li key={r}>{r}</li>)}</ul>
            </Tarjeta>
          ) : null}
        </div>
      </section>

      <p className="mt-10 text-center">
        <Link href="/" className="inline-flex min-h-12 items-center rounded-2xl px-5 font-semibold text-pulse-deep underline underline-offset-4">Hacer otra campaña</Link>
      </p>
    </Marco>
  );
}

function Marco({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-16 pt-4">
      <header className="mb-6 flex items-center justify-between">
        <Logo />
        <Link href="/" className="min-h-11 content-center rounded-xl px-2 text-sm font-semibold text-ink-soft hover:text-ink">Nueva campaña</Link>
      </header>
      {children}
    </main>
  );
}

function Celular({ etiqueta, lleno = false, children }: { etiqueta: string; lleno?: boolean; children: React.ReactNode }) {
  return (
    <figure className="flex w-[78%] shrink-0 snap-center flex-col items-center sm:w-auto">
      <div className="relative w-full max-w-[250px] rounded-[34px] bg-ink p-2.5 shadow-[0_24px_50px_-20px_rgb(34_27_46/0.55)]">
        <span className="absolute left-1/2 top-3.5 z-10 h-4 w-16 -translate-x-1/2 rounded-full bg-ink" aria-hidden="true" />
        <div className={`aspect-[9/19] overflow-hidden rounded-[26px] bg-white ${lleno ? "" : "pt-6"}`}>{children}</div>
      </div>
      <figcaption className="mt-3 text-sm font-medium text-ink-soft">{etiqueta}</figcaption>
    </figure>
  );
}

function Tarjeta({ titulo, children, acento = false, ancho = false }: { titulo: string; children: React.ReactNode; acento?: boolean; ancho?: boolean }) {
  return (
    <article className={`min-w-0 rounded-3xl bg-card p-5 shadow-soft ${acento ? "border-l-4 border-pulse" : ""} ${ancho ? "sm:col-span-2" : ""}`}>
      <h3 className="mb-2 text-lg font-bold">{titulo}</h3>
      {children}
    </article>
  );
}

function Cargando() {
  return (
    <div aria-label="Cargando tu campaña" className="space-y-6">
      <Esqueleto className="h-6 w-40" />
      <Esqueleto className="h-24 w-full" />
      <div className="flex gap-5 overflow-hidden">
        <Esqueleto className="aspect-[9/19] w-[78%] max-w-[250px] shrink-0 rounded-[34px]" />
        <Esqueleto className="aspect-[9/19] w-[78%] max-w-[250px] shrink-0 rounded-[34px]" />
      </div>
      <Esqueleto className="h-14 w-full" />
    </div>
  );
}
