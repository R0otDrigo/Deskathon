"use client";
/* eslint-disable @next/next/no-img-element -- fotos en data URL y PNG de la API: next/image no aporta aquí */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, LayoutGroup, animate, motion, useMotionValue, useTransform } from "framer-motion";
import type { Agente, Campana, Evento, Formato, Jurado, Voto } from "@/lib/types";
import { Aviso, Esqueleto, LineaPulso, Logo } from "@/components/ui";
import { MapaCalor } from "@/components/MapaCalor";
import { ESTILOS, FASES, FORMATOS, PERSONAJES, indiceFase, sinPrefijo, ordenTablero, progreso, type EstadoGuerra, type IntentoPieza } from "./estado";
import { usePelea } from "./usePelea";

const LETRAS = "ABCDEFGHIJ";

export default function CuartoDeGuerra({ id }: { id: string }) {
  const router = useRouter();
  const { estado: s, pelea, noExiste, modo, cortes, repetir, saltar, reintentar } = usePelea(id);
  const [pestana, setPestana] = useState<"tablero" | "agentes" | "jurado">("tablero");
  const [reintentando, setReintentando] = useState(false);
  const [falloReintento, setFalloReintento] = useState(false);

  const ids = useMemo(() => Object.keys(s.campanas).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [s.campanas]);
  const letra = (c: string) => LETRAS[ids.indexOf(c)] ?? "?";
  const lista = !!s.entrega;
  const fallida = s.estado === "fallida";

  // En vivo, al terminar, llevamos a la persona a su campaña.
  const [cuenta, setCuenta] = useState<number | null>(null);
  useEffect(() => {
    if (!lista || modo !== "vivo") return;
    let n = 8;
    const t = setInterval(() => {
      n -= 1; setCuenta(n);
      if (n <= 0) { clearInterval(t); router.push(`/resultado/${id}`); }
    }, 1000);
    return () => clearInterval(t);
  }, [lista, modo, id, router]);

  if (noExiste) {
    return (
      <main className="ecg-paper grid min-h-dvh place-items-center p-5">
        <Aviso oscuro titulo="No encontramos esta pelea" texto="Puede que el link esté incompleto o que la pelea ya no exista. Empieza una nueva en un minuto." accion="Empezar una pelea" href="/" />
      </main>
    );
  }

  async function onReintentar() {
    setReintentando(true); setFalloReintento(false);
    const ok = await reintentar();
    setReintentando(false); setFalloReintento(!ok);
  }

  const { pct, faltan } = progreso(s);
  const tabs = [
    { id: "tablero", nombre: "Campañas" },
    { id: "agentes", nombre: "Equipo" },
    { id: "jurado", nombre: "Jurado" },
  ] as const;

  return (
    <main className="ecg-paper min-h-dvh text-night-ink">
      <header className="sticky top-0 z-30 border-b border-night-line bg-night/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center gap-3 px-4 py-2.5 lg:px-6">
          <Logo oscuro />
          <div className="ml-auto flex min-w-0 items-center gap-3">
            {pelea && (
              <div className="min-w-0 text-right">
                <p className="truncate font-display text-sm font-bold">{pelea.negocio.nombre}</p>
                <p className="truncate text-xs text-night-soft">{pelea.negocio.producto} · {pelea.negocio.precio}</p>
              </div>
            )}
            {pelea?.foto && (
              <img src={pelea.foto} alt={`Foto de ${pelea.negocio.producto}`} className="h-10 w-10 shrink-0 rounded-xl bg-white/90 object-contain p-0.5" />
            )}
          </div>
        </div>
        <BarraFases s={s} pct={pct} faltan={faltan} />
      </header>

      {modo === "repeticion" && (
        <div className="mx-auto mt-3 flex max-w-[1400px] items-center justify-between gap-3 px-4 lg:px-6">
          <p className="flex items-center gap-2 rounded-full bg-night-2 px-4 py-2 text-sm text-night-soft">
            <span className="beat inline-block h-2 w-2 rounded-full bg-pulse" aria-hidden="true" /> Repitiendo la pelea, 6 veces más rápido
          </p>
          <button type="button" onClick={saltar} className="min-h-11 rounded-full border border-night-line px-4 text-sm font-semibold hover:bg-night-2">Saltar al final</button>
        </div>
      )}
      {cortes >= 3 && !lista && (
        <p role="status" className="mx-auto mt-3 max-w-[1400px] px-4 text-sm text-night-soft lg:px-6">Se cortó la conexión. Volviendo a conectar…</p>
      )}

      {/* Pestañas en celular */}
      <nav className="mx-auto mt-3 flex max-w-xl gap-1 px-4 lg:hidden" role="tablist" aria-label="Secciones">
        {tabs.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={pestana === t.id} aria-controls={`panel-${t.id}`} onClick={() => setPestana(t.id)}
            className={`min-h-11 flex-1 rounded-full text-sm font-semibold transition ${pestana === t.id ? "bg-night-ink text-night" : "bg-night-2/90 text-night-soft"}`}>
            {t.nombre}
          </button>
        ))}
      </nav>

      <div className="mx-auto grid max-w-[1400px] gap-5 px-4 pb-40 pt-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)_minmax(0,360px)] lg:px-6">
        <section id="panel-agentes" role="tabpanel" aria-label="Equipo" className={`${pestana === "agentes" ? "" : "hidden"} lg:block`}>
          <Titulo>El equipo trabajando</Titulo>
          <LineaTiempo eventos={s.eventos} hallazgos={s.hallazgos.length} />
        </section>

        <section id="panel-tablero" role="tabpanel" aria-label="Campañas" className={`${pestana === "tablero" ? "" : "hidden"} min-w-0 lg:block`}>
          {fallida || (s.error && !s.error.reintento) ? (
            <div className="mb-5">
              <Aviso oscuro titulo="La pelea se detuvo"
                texto={`${s.error?.mensaje || "Algo falló en el camino."} Tus datos están guardados: podemos seguir desde donde se quedó.`}
                accion={reintentando ? "Reintentando…" : "Intentar de nuevo"} onAccion={onReintentar} />
              {falloReintento && <p role="alert" className="mt-2 text-center text-sm text-night-soft">No pudimos relanzarla. Revisa tu internet y vuelve a tocar el botón.</p>}
            </div>
          ) : s.error ? (
            <p role="status" className="mb-4 rounded-2xl border border-night-line bg-night-2 px-4 py-3 text-sm text-night-soft">{s.error.mensaje} Lo estamos intentando otra vez.</p>
          ) : null}

          {s.duelo && ((s.estado === "ronda1" && s.duelo.ronda === 1) || (s.estado === "final" && s.duelo.ronda === 3)) && !lista && (
            <Duelo s={s} letra={letra} />
          )}
          {Object.keys(s.piezas).length > 0 && <Taller id={id} piezas={s.piezas} />}
          <Titulo>{s.estado === "final" ? "La final" : "Tablero de campañas"}</Titulo>
          <Tablero s={s} letra={letra} />
        </section>

        <section id="panel-jurado" role="tabpanel" aria-label="Jurado" className={`${pestana === "jurado" ? "" : "hidden"} min-w-0 lg:block`}>
          {pelea?.plan === "agencia" && <Enjambre s={s} letra={letra} segmentos={pelea.segmentos} />}
          <Titulo>El jurado</Titulo>
          <PanelJurado s={s} letra={letra} segmentos={pelea?.plan === "empresa" ? pelea.segmentos ?? [] : []} />
        </section>
      </div>

      <AnimatePresence>
        {lista && (
          <motion.div initial={{ y: 120 }} animate={{ y: 0 }} exit={{ y: 120 }} transition={{ type: "spring", damping: 22 }}
            className="fixed inset-x-0 bottom-0 z-40 border-t border-night-line bg-night/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur">
            <div className="mx-auto flex max-w-xl flex-col gap-2">
              <p className="text-center font-display text-lg font-bold">
                Ganó la campaña {letra(s.entrega!.ganadora)}: “{s.campanas[s.entrega!.ganadora]?.titular}”
              </p>
              <Link href={`/resultado/${id}`} className="flex min-h-14 items-center justify-center gap-3 rounded-2xl bg-pulse font-display text-lg font-bold text-white shadow-lift hover:bg-pulse-deep">
                <LineaPulso className="h-6 w-12" vivo={false} /> Ver mi campaña
              </Link>
              <div className="flex items-center justify-center gap-4 text-sm text-night-soft">
                {modo === "vivo" && cuenta !== null && cuenta > 0 && <span aria-live="polite">Te llevamos en {cuenta} s</span>}
                {modo !== "repeticion" && (
                  <button type="button" onClick={repetir} className="min-h-11 font-semibold underline underline-offset-4 hover:text-night-ink">Repetir la pelea</button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

function Titulo({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 mt-1 font-display text-lg font-bold text-night-ink">{children}</h2>;
}

// ---------------- Fases ----------------

function BarraFases({ s, pct, faltan }: { s: EstadoGuerra; pct: number; faltan: number }) {
  const actual = indiceFase(s.entrega ? "lista" : s.etapa);
  const fallida = s.estado === "fallida";
  const min = Math.floor(faltan / 60), seg = faltan % 60;
  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-3 lg:px-6">
      <ol className="flex gap-1 overflow-x-auto" aria-label="Fases de la pelea">
        {FASES.map((f, i) => {
          const hecha = i < actual, ahora = i === actual && !fallida;
          return (
            <li key={f.id} aria-current={ahora ? "step" : undefined} aria-label={`${f.nombre}${hecha ? ", hecho" : ahora ? ", ahora" : ""}`}
              className={`flex min-w-0 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold sm:flex-1 sm:px-2 sm:text-sm ${ahora ? "flex-1 bg-pulse px-3 text-white" : fallida && i === actual ? "flex-1 border border-pulse px-3 text-[#fca5a5]" : hecha ? "w-8 shrink-0 bg-night-2 text-night-ink sm:w-auto" : "w-8 shrink-0 text-night-soft/70 sm:w-auto"}`}>
              {ahora && <span className="beat inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-white" aria-hidden="true" />}
              {hecha && <span aria-hidden="true" className="text-[#4ade80]">✓</span>}
              {!hecha && !ahora && !(fallida && i === actual) && <span aria-hidden="true" className="sm:hidden">{i + 1}</span>}
              <span className={`truncate ${ahora || (fallida && i === actual) ? "" : "hidden sm:inline"}`}>{f.nombre}{fallida && i === actual ? ": se detuvo" : ""}</span>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-night-line" role="progressbar" aria-label="Avance de la pelea" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}>
          <motion.div className="h-full rounded-full bg-pulse" animate={{ width: `${Math.max(3, pct * 100)}%` }} transition={{ duration: 0.6 }} />
        </div>
        <span className="shrink-0 text-xs tabular-nums text-night-soft">
          {s.entrega ? "¡Lista!" : fallida ? "Detenida" : `Faltan ~${min ? `${min} min ` : ""}${seg} s`}
        </span>
      </div>
    </div>
  );
}

// ---------------- Línea de tiempo ----------------

export function Avatar({ agente, color, inicial, size = 40 }: { agente?: Agente; color?: string; inicial?: string; size?: number }) {
  const p = agente ? PERSONAJES[agente] : undefined;
  return (
    <span className="grid shrink-0 place-items-center rounded-full font-display font-bold text-white"
      style={{ width: size, height: size, background: color ?? p?.color, fontSize: size * 0.42 }} aria-hidden="true">
      {inicial ?? p?.inicial}
    </span>
  );
}

function LineaTiempo({ eventos, hallazgos }: { eventos: Evento[]; hallazgos: number }) {
  // Votos y puntajes van al tablero y al jurado; aquí lo que cuenta cada agente.
  const ultimoEnjambre = eventos.findLast((e) => e.tipo === "enjambre.progreso")?.id;
  const visibles = eventos.filter((e) => e.tipo !== "elo.actualizado" && e.tipo !== "duelo" && e.tipo !== "voto"
    && (e.tipo !== "enjambre.progreso" || e.id === ultimoEnjambre)).slice(-40).reverse();
  if (!visibles.length) {
    return (
      <ul className="space-y-3" aria-label="Cargando">
        {[0, 1, 2, 3].map((i) => <li key={i} className="flex gap-3"><Esqueleto noche className="h-10 w-10 rounded-full" /><Esqueleto noche className="h-16 flex-1" /></li>)}
        <li className="pt-1 text-sm text-night-soft">Don Pulso está armando el equipo…</li>
      </ul>
    );
  }
  return (
    <ol className="relative space-y-2 lg:max-h-[calc(100dvh-180px)] lg:overflow-y-auto lg:pr-1" aria-live="polite" aria-relevant="additions">
      <AnimatePresence initial={false}>
        {visibles.map((e) => {
          const p = PERSONAJES[e.agente] ?? PERSONAJES.orquestador;
          const fuente = e.tipo === "investigacion.hallazgo" ? (e.datos as { hallazgo?: { fuente?: { url: string; titulo: string } } })?.hallazgo?.fuente : undefined;
          const rechazo = e.tipo === "revisor.rechazada";
          return (
            <motion.li key={e.id} layout initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}
              className={`flex gap-3 rounded-2xl border p-3 ${rechazo ? "border-pulse/60 bg-pulse/10" : "border-night-line bg-night-2/80"}`}>
              <Avatar agente={e.agente} size={36} />
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span className="font-semibold" style={{ color: p.color }}>{p.nombre}</span>
                  {p.rol && <span className="text-night-soft">, {p.rol}</span>}
                  <time className="float-right text-xs tabular-nums text-night-soft/70" dateTime={e.hora}>
                    {new Date(e.hora).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  </time>
                </p>
                <p className="mt-0.5 text-[15px] leading-snug text-night-ink">{sinPrefijo(e.mensaje)}</p>
                {fuente?.url && (
                  <a href={fuente.url} target="_blank" rel="noreferrer" className="mt-1 inline-block max-w-full truncate text-xs text-night-soft underline underline-offset-2 hover:text-night-ink">
                    Fuente: {fuente.titulo || new URL(fuente.url).hostname}
                  </a>
                )}
              </div>
            </motion.li>
          );
        })}
      </AnimatePresence>
      {hallazgos > 0 && <li className="sr-only">{hallazgos} datos encontrados</li>}
    </ol>
  );
}

// ---------------- Tablero ----------------

function Puntaje({ valor }: { valor: number }) {
  const mv = useMotionValue(valor);
  const txt = useTransform(mv, (v) => Math.round(v).toString());
  useEffect(() => { const c = animate(mv, valor, { duration: 0.9, ease: "easeOut" }); return c.stop; }, [mv, valor]);
  return <motion.span className="tabular-nums">{txt}</motion.span>;
}

function Tablero({ s, letra }: { s: EstadoGuerra; letra: (id: string) => string }) {
  const orden = ordenTablero(s);
  if (!orden.length) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3, 4, 5].map((i) => <Esqueleto key={i} noche className="h-32" />)}
        <p className="text-sm text-night-soft sm:col-span-2">Los Creativos están por presentar sus campañas…</p>
      </div>
    );
  }
  const lider = orden.find((c) => c.estado !== "eliminada");
  return (
    <LayoutGroup>
      <ol className="grid gap-3 sm:grid-cols-2" aria-label="Campañas ordenadas por puntaje">
        {orden.map((c, i) => (
          <TarjetaCampana key={c.id} c={c} letra={letra(c.id)} puesto={i + 1} lider={c.id === lider?.id && c.elo > 1000}
            delta={s.delta[c.id] ?? 0} ganadora={s.entrega?.ganadora === c.id} />
        ))}
      </ol>
    </LayoutGroup>
  );
}

function TarjetaCampana({ c, letra, puesto, lider, delta, ganadora }: {
  c: Campana; letra: string; puesto: number; lider: boolean; delta: number; ganadora: boolean;
}) {
  const fuera = c.estado === "eliminada";
  const destacada = ganadora || lider;
  return (
    <motion.li layout transition={{ type: "spring", stiffness: 260, damping: 28 }}
      className={`relative overflow-hidden rounded-2xl border-2 p-4 ${fuera ? "border-night-line bg-night-2/40 opacity-45 grayscale" : destacada ? "border-pulse bg-night-2 shadow-[0_0_0_4px_rgb(229_36_63/0.15),0_18px_40px_-20px_rgb(229_36_63/0.8)]" : "border-night-line bg-night-2"}`}
      aria-label={`Campaña ${letra}, puesto ${puesto}, puntaje ${Math.round(c.elo)}${fuera ? ", eliminada" : ""}${ganadora ? ", ganadora" : ""}`}>
      <div className="flex items-start gap-3">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl font-display text-lg font-extrabold ${destacada ? "bg-pulse text-white" : "bg-night-line text-night-ink"}`}>{letra}</span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-night-soft">{ESTILOS[c.estilo] ?? c.estilo} · {c.creativo}</p>
          <h3 className={`mt-0.5 text-[17px] font-bold leading-snug ${fuera ? "line-through decoration-2" : ""}`}>{c.titular}</h3>
        </div>
        <div className="text-right">
          <p className={`font-display text-2xl font-extrabold leading-none ${destacada ? "text-pulse" : ""}`}><Puntaje valor={c.elo} /></p>
          <p className="mt-1 text-[11px] text-night-soft">puntaje</p>
          <AnimatePresence mode="popLayout">
            {delta !== 0 && !fuera && (
              <motion.p key={`${c.elo}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className={`text-xs font-bold tabular-nums ${delta > 0 ? "text-[#4ade80]" : "text-night-soft"}`}>
                {delta > 0 ? `▲ ${delta}` : `▼ ${-delta}`}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </div>
      <p className="mt-2 line-clamp-2 text-sm text-night-soft">{c.concepto}</p>
      {c.cambios?.length ? <p className="mt-2 text-xs text-[#facc15]">Mejorada: {c.cambios[0]}</p> : null}
      <div className="mt-2 flex items-center gap-2 text-xs font-semibold">
        {ganadora && <span className="rounded-full bg-pulse px-2.5 py-1 text-white">Ganadora</span>}
        {fuera && <span className="rounded-full bg-night-line px-2.5 py-1 text-night-soft">Eliminada</span>}
        {c.estado === "finalista" && !ganadora && <span className="rounded-full bg-night-line px-2.5 py-1 text-night-ink">Finalista</span>}
      </div>
      {destacada && delta > 0 && !fuera && (
        <LineaPulso key={c.elo} className="pointer-events-none absolute bottom-1 right-2 h-6 w-20 text-pulse" />
      )}
    </motion.li>
  );
}

function Duelo({ s, letra }: { s: EstadoGuerra; letra: (id: string) => string }) {
  const d = s.duelo!;
  const a = s.campanas[d.a], b = s.campanas[d.b];
  const j = s.jurados[d.jurado];
  const voto = [...s.votos].reverse().find((v) => v.jurado === d.jurado && ((v.a === d.a && v.b === d.b) || (v.a === d.b && v.b === d.a)));
  if (!a || !b) return null;
  return (
    <div className="mb-5 rounded-3xl border border-night-line bg-night-2/90 p-4" aria-live="polite">
      <p className="mb-3 text-center text-xs font-semibold text-night-soft">{d.ronda === 3 ? "Duelo de la final" : "Duelo de la primera ronda"}</p>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        {[a, b].map((c, i) => {
          const gano = voto?.ganadora === c.id, perdio = voto && voto.ganadora !== c.id;
          return (
            <motion.div key={c.id} animate={{ scale: gano ? 1.04 : 1, opacity: perdio ? 0.5 : 1 }}
              className={`rounded-2xl border-2 p-3 ${gano ? "border-pulse" : "border-night-line"} ${i ? "order-3" : ""}`}>
              <span className="font-display text-2xl font-extrabold">{letra(c.id)}</span>
              <p className="line-clamp-3 text-sm leading-snug">{c.titular}</p>
            </motion.div>
          );
        })}
        <span className="order-2 font-display text-lg font-extrabold text-pulse">vs</span>
      </div>
      {j && (
        <div className="mt-3 flex items-start gap-3">
          <Avatar color={j.color} inicial={j.nombre[0]} size={36} />
          <div className="relative min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-night-ink px-3 py-2 text-night">
            <p className="text-xs font-semibold text-ink-soft">{j.nombre}, {j.edad}</p>
            {voto ? (
              <>
                <p className="text-[15px] leading-snug">Me quedo con la {letra(voto.ganadora)}. {voto.razon}</p>
                <p className="mt-1 text-xs text-ink-soft">Porque: {voto.evidencia}</p>
              </>
            ) : (
              <p className="flex items-center gap-1 py-1" aria-label={`${j.nombre} está pensando`}>
                {[0, 1, 2].map((i) => <motion.span key={i} className="h-2 w-2 rounded-full bg-ink-soft" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }} />)}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- Piezas y Revisora ----------------

function Taller({ id, piezas }: { id: string; piezas: EstadoGuerra["piezas"] }) {
  return (
    <div className="mb-8">
      <Titulo>Las piezas, revisadas por Revi</Titulo>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {FORMATOS.filter((f) => piezas[f.id]?.length).map((f) => (
          <PiezaEnRevision key={f.id} id={id} formato={f.id} nombre={f.nombre} intentos={piezas[f.id]!} />
        ))}
      </div>
    </div>
  );
}

function PiezaEnRevision({ id, formato, nombre, intentos }: { id: string; formato: Formato; nombre: string; intentos: IntentoPieza[] }) {
  const ultima = intentos.at(-1)!;
  const rechazada = [...intentos].reverse().find((x) => x.estado === "rechazada");
  const viendoRechazo = ultima.estado === "rechazada";
  const mostrar = ultima;
  return (
    <figure className="rounded-2xl border border-night-line bg-night-2 p-2">
      <div className="relative overflow-hidden rounded-xl bg-night" style={{ aspectRatio: "4 / 5" }}>
        <AnimatePresence mode="wait">
          <motion.img key={mostrar.intento} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            src={`/api/peleas/${id}/pieza/${formato}?intento=${mostrar.intento}`} alt={`${nombre}, versión ${mostrar.intento}`}
            className={`h-full w-full object-contain ${viendoRechazo ? "opacity-60" : ""}`} />
        </AnimatePresence>
        {viendoRechazo && (
          <motion.span initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", damping: 12 }}
            className="sello absolute left-1/2 top-1/2 -ml-[52px] -mt-4 w-[104px] rounded-lg px-2 py-1 text-center text-sm">
            RECHAZADA
          </motion.span>
        )}
        {ultima.estado === "aprobada" && (
          <span className="absolute right-1.5 top-1.5 rounded-full bg-ok px-2 py-0.5 text-xs font-bold text-white">Aprobada</span>
        )}
        {ultima.estado === "pendiente" && <span className="absolute inset-x-0 bottom-0 h-1 animate-pulse bg-pulse" aria-hidden="true" />}
        {rechazada && !viendoRechazo && (
          <span className="absolute bottom-1.5 left-1.5 w-2/5 overflow-hidden rounded-md border-2 border-pulse bg-night">
            <img src={`/api/peleas/${id}/pieza/${formato}?intento=${rechazada.intento}`} alt={`${nombre}, versión rechazada`} className="w-full opacity-60" />
            <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 rotate-[-12deg] bg-pulse text-center text-[8px] font-extrabold leading-tight text-white">RECHAZADA</span>
          </span>
        )}
      </div>
      <figcaption className="mt-2 px-1 text-sm">
        <span className="font-semibold">{nombre}</span>
        {rechazada && (
          <span className={`mt-1 block text-xs leading-snug ${viendoRechazo ? "text-[#fca5a5]" : "text-night-soft"}`}>
            {viendoRechazo ? "Revi la rechazó: " : "Corregida. Antes: "}{rechazada.motivo}
          </span>
        )}
        {!rechazada && ultima.estado === "pendiente" && <span className="block text-xs text-night-soft">Revi la está mirando…</span>}
      </figcaption>
    </figure>
  );
}

// ---------------- Jurado ----------------

function PanelJurado({ s, letra, segmentos }: { s: EstadoGuerra; letra: (id: string) => string; segmentos: { id: string; nombre: string }[] }) {
  const [seg, setSeg] = useState<string>("todos");
  const jurados = Object.values(s.jurados).filter((j) => seg === "todos" || j.segmento === seg);
  const votos = [...s.votos].reverse().filter((v) => seg === "todos" || (v.segmento ?? s.jurados[v.jurado]?.segmento) === seg);
  if (!Object.keys(s.jurados).length) {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => <Esqueleto key={i} noche className="h-20" />)}
        <p className="text-sm text-night-soft">Cata está eligiendo a los compradores con lo que encontró Invés…</p>
      </div>
    );
  }
  return (
    <div>
      {segmentos.length > 0 && (
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label="Ver por grupo de clientes">
          {[{ id: "todos", nombre: "Todos" }, ...segmentos].map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={seg === x.id} onClick={() => setSeg(x.id)}
              className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${seg === x.id ? "bg-night-ink text-night" : "bg-night-2 text-night-soft"}`}>
              {x.nombre}
            </button>
          ))}
        </div>
      )}
      <h3 className="mb-2 font-display font-bold">Lo que van diciendo</h3>
      {votos.length === 0 ? (
        <p className="text-sm text-night-soft">Todavía nadie vota. Cada voto llega con su razón y su prueba.</p>
      ) : (
        <ol className="space-y-3 lg:max-h-[55dvh] lg:overflow-y-auto lg:pr-1">
          <AnimatePresence initial={false}>
            {votos.slice(0, 30).map((v) => <BurbujaVoto key={`${v.jurado}-${v.a}-${v.b}-${v.ronda}`} v={v} j={s.jurados[v.jurado]} letra={letra} titular={s.campanas[v.ganadora]?.titular} />)}
          </AnimatePresence>
        </ol>
      )}
      <h3 className="mb-2 mt-6 font-display font-bold">Quiénes votan</h3>
      <ul className="space-y-1.5">
        {jurados.map((j) => <FichaJurado key={j.id} j={j} votos={s.votos.filter((v) => v.jurado === j.id).length} />)}
      </ul>
    </div>
  );
}

function FichaJurado({ j, votos }: { j: Jurado; votos: number }) {
  return (
    <li className="rounded-2xl border border-night-line bg-night-2">
      <details className="group">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3 py-2">
          <Avatar color={j.color} inicial={j.nombre[0]} size={32} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{j.nombre}, {j.edad} <span className="font-normal text-night-soft">de {j.distrito}</span></span>
            <span className="block truncate text-xs text-night-soft">{j.perfil}</span>
          </span>
          {votos > 0 && <span className="shrink-0 text-xs text-night-soft">{votos} {votos === 1 ? "voto" : "votos"}</span>}
          <span aria-hidden="true" className="text-night-soft transition group-open:rotate-180">▾</span>
        </summary>
        <div className="space-y-1 px-3 pb-3 text-sm">
          <p>Valora: {j.valora}</p>
          <p>No le gusta: {j.rechaza}</p>
          <p className="border-l-2 border-pulse pl-2 text-night-soft">
            Se basa en: “{j.evidencia.texto}”
            {j.evidencia.fuente?.url && <> <a className="underline" href={j.evidencia.fuente.url} target="_blank" rel="noreferrer">ver fuente</a></>}
          </p>
        </div>
      </details>
    </li>
  );
}

function BurbujaVoto({ v, j, letra, titular }: { v: Voto; j?: Jurado; letra: (id: string) => string; titular?: string }) {
  return (
    <motion.li layout initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} className="flex items-start gap-2.5">
      <Avatar color={j?.color ?? "#3b82f6"} inicial={j?.nombre[0] ?? "J"} size={32} />
      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-night-2 px-3 py-2">
        <p className="text-xs text-night-soft">
          <span className="font-semibold text-night-ink">{j?.nombre ?? "Jurado"}</span> eligió <span className="font-bold text-pulse">{letra(v.ganadora)}</span> sobre {letra(v.ganadora === v.a ? v.b : v.a)}
          {v.ronda === 3 && " · final"}
        </p>
        <p className="mt-0.5 text-[15px] leading-snug">“{v.razon}”</p>
        <p className="mt-1 text-xs text-night-soft">Prueba: {v.evidencia}</p>
        {titular && <p className="sr-only">Campaña elegida: {titular}</p>}
      </div>
    </motion.li>
  );
}

// ---------------- Enjambre (Agencia) ----------------

function Enjambre({ s, letra, segmentos }: { s: EstadoGuerra; letra: (id: string) => string; segmentos?: { id: string; nombre: string; peso: number }[] }) {
  const e = s.enjambre;
  return (
    <div className="mb-6 rounded-3xl border border-night-line bg-night-2 p-4">
      <h2 className="font-display text-lg font-bold">El enjambre</h2>
      {e ? (
        <>
          <p className="mt-1 text-night-soft" aria-live="polite">
            <span className="font-display text-3xl font-extrabold tabular-nums text-night-ink">{e.evaluados}</span> de {e.total} opinaron
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-night-line">
            <motion.div className="h-full bg-pulse" animate={{ width: `${(e.evaluados / Math.max(1, e.total)) * 100}%` }} />
          </div>
          <div className="mt-4">
            <MapaCalor oscuro celdas={e.celdas} segmentos={segmentos} campanas={s.campanas} letra={letra} />
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-night-soft">Cientos de compradores de prueba van a opinar sobre las finalistas.</p>
          <Esqueleto noche className="mt-3 h-24" />
        </>
      )}
    </div>
  );
}
