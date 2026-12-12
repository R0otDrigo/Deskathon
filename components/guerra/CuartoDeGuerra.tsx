"use client";
/* eslint-disable @next/next/no-img-element -- fotos en data URL y PNG de la API: next/image no aporta aquí */

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, LayoutGroup, MotionConfig, animate, motion, useMotionValue, useTransform } from "framer-motion";
import type { Agente, Campana, Evento, Formato, Jurado, Pelea, Voto } from "@/lib/types";
import { Aviso, Esqueleto, LineaPulso, Logo } from "@/components/ui";
import { MapaCalor } from "@/components/MapaCalor";
import { ESTILOS, FASES, FORMATOS, PERSONAJES, indiceFase, sinPrefijo, ordenTablero, progreso, type EstadoGuerra, type IntentoPieza } from "./estado";
import { usePelea } from "./usePelea";
import "./guerra.css";

const LETRAS = "ABCDEFGHIJ";
type Letra = (id: string) => string;
type Pestana = "equipo" | "jurado" | "piezas";

// embed: dentro del panel de Deska, sin la fila del logo (el panel ya pone la suya).
export default function CuartoDeGuerra({ id, embed = false }: { id: string; embed?: boolean }) {
  const router = useRouter();
  const urlResultado = `/resultado/${id}${embed ? "?embed=1" : ""}`;
  const { estado: s, pelea, noExiste, modo, cortes, repetir, saltar, reintentar } = usePelea(id);
  const [pestana, setPestana] = useState<Pestana>("equipo");
  const [reintentando, setReintentando] = useState(false);
  const [falloReintento, setFalloReintento] = useState(false);
  const pestanas = useRef<HTMLDivElement>(null);

  const ids = useMemo(() => Object.keys(s.campanas).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [s.campanas]);
  const letra: Letra = (c) => LETRAS[ids.indexOf(c)] ?? "?";
  const lista = !!s.entrega;
  const fallida = s.estado === "fallida" || (!!s.error && !s.error.reintento);
  const hayPiezas = Object.keys(s.piezas).length > 0;
  const piezasEnRing = !lista && !fallida && (s.etapa === "diseñando" || s.etapa === "revisando");

  // En vivo, al terminar, llevamos a la persona a su campaña.
  const [cuenta, setCuenta] = useState<number | null>(null);
  useEffect(() => {
    if (!lista || modo !== "vivo") return;
    let n = 8;
    const t = setInterval(() => {
      n -= 1; setCuenta(n);
      if (n <= 0) { clearInterval(t); router.push(urlResultado); }
    }, 1000);
    return () => clearInterval(t);
  }, [lista, modo, urlResultado, router]);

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

  const tabs: { id: Pestana; nombre: string }[] = [
    { id: "equipo", nombre: "Equipo" },
    { id: "jurado", nombre: pelea?.plan === "agencia" ? "Compradores" : "Jurado" },
    ...(hayPiezas ? [{ id: "piezas" as const, nombre: "Piezas" }] : []),
  ];
  const verPestana = (t: Pestana) => {
    setPestana(t);
    pestanas.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const oculto = (t: Pestana) => (pestana === t ? "" : "hidden lg:block");

  return (
    <MotionConfig reducedMotion="user">
      <main className="ecg-paper min-h-dvh text-night-ink">
        <Cabecera s={s} pelea={pelea} modo={modo} embed={embed} />

        {modo === "repeticion" && (
          <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-4 pt-3 lg:px-6">
            <p className="text-sm text-night-soft">Repitiendo la pelea, 6 veces más rápido</p>
            <button type="button" onClick={saltar} className="min-h-12 shrink-0 rounded-full border-2 border-night-line px-4 text-sm font-semibold hover:border-night-soft">Saltar al final</button>
          </div>
        )}
        {cortes >= 3 && !lista && (
          <p role="status" className="mx-auto max-w-[1400px] px-4 pt-3 text-sm text-sol lg:px-6">Se cortó la conexión. Volviendo a conectar…</p>
        )}

        <div className={`mx-auto grid max-w-[1400px] items-start gap-x-6 gap-y-5 px-4 pt-4 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)_minmax(0,360px)] lg:px-6 ${lista ? "pb-48" : "pb-16"}`}>
          {/* Centro: el ring, el tablero y (en celular) las pestañas */}
          <div className="min-w-0 space-y-5 lg:col-start-2 lg:row-start-1">
            {fallida ? (
              <div>
                <Aviso oscuro titulo="La pelea se detuvo"
                  texto={`${s.error?.mensaje ? sinPrefijo(s.error.mensaje) : "Algo falló en el camino."} Tus datos están guardados: podemos seguir desde donde se quedó.`}
                  accion={reintentando ? "Reintentando…" : "Intentar de nuevo"} onAccion={onReintentar} />
                {falloReintento && <p role="alert" className="mt-2 text-center text-sm text-night-soft">No pudimos relanzarla. Revisa tu internet y vuelve a tocar el botón.</p>}
              </div>
            ) : (
              <Ring s={s} pelea={pelea} id={id} letra={letra} />
            )}
            {s.error?.reintento && !fallida && (
              <p role="status" className="rounded-2xl border border-night-line bg-night-2 px-4 py-3 text-sm text-night-soft">{sinPrefijo(s.error.mensaje)} Lo estamos intentando otra vez.</p>
            )}

            <Tablero s={s} letra={letra} />

            <Ticker eventos={s.eventos} onVerTodo={() => verPestana("equipo")} />

            <div ref={pestanas} role="tablist" aria-label="Más de la pelea" className="sticky top-[calc(109px+max(0.75rem,env(safe-area-inset-top)))] z-20 -mx-4 flex gap-1 bg-night/95 px-4 py-2 backdrop-blur lg:hidden"
              onKeyDown={(e) => {
                if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                const i = tabs.findIndex((t) => t.id === pestana);
                const sig = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length].id;
                setPestana(sig);
                document.getElementById(`tab-${sig}`)?.focus();
              }}>
              {tabs.map((t) => (
                <button key={t.id} id={`tab-${t.id}`} role="tab" type="button" aria-selected={pestana === t.id} aria-controls={`panel-${t.id}`}
                  tabIndex={pestana === t.id ? 0 : -1} onClick={() => setPestana(t.id)}
                  className={`min-h-12 flex-1 rounded-full text-[15px] font-semibold transition-colors ${pestana === t.id ? "bg-night-ink text-night" : "bg-night-2 text-night-soft hover:text-night-ink"}`}>
                  {t.nombre}
                </button>
              ))}
            </div>

            {hayPiezas && (
              <section id="panel-piezas" role="tabpanel" aria-labelledby="tab-piezas" className={pestana === "piezas" ? (piezasEnRing ? "lg:hidden" : "") : piezasEnRing ? "hidden" : "hidden lg:block"}>
                <Titulo>Las piezas, revisadas por Revi</Titulo>
                <Taller id={id} piezas={s.piezas} />
              </section>
            )}
          </div>

          <section id="panel-equipo" role="tabpanel" aria-labelledby="tab-equipo" className={`min-w-0 lg:sticky lg:top-[132px] lg:col-start-1 lg:row-start-1 ${oculto("equipo")}`}>
            <Titulo>El equipo trabajando</Titulo>
            <LineaTiempo eventos={s.eventos} />
          </section>

          <section id="panel-jurado" role="tabpanel" aria-labelledby="tab-jurado" className={`min-w-0 lg:col-start-3 lg:row-start-1 ${oculto("jurado")}`}>
            {pelea?.plan === "agencia" && <Enjambre s={s} letra={letra} segmentos={pelea.segmentos} />}
            <PanelJurado s={s} letra={letra} segmentos={pelea?.plan === "empresa" ? pelea.segmentos ?? [] : []} />
          </section>
        </div>

        <AnimatePresence>
          {lista && (
            <motion.div initial={{ y: 140 }} animate={{ y: 0 }} exit={{ y: 140 }} transition={{ type: "spring", damping: 24, delay: 1.2 }}
              className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-night-line bg-night/95 px-4 pt-3 backdrop-blur">
              <div className="mx-auto flex max-w-xl flex-col gap-1">
                <Link href={urlResultado} className="flex min-h-14 items-center justify-center gap-3 rounded-2xl bg-pulse font-display text-lg font-bold text-white shadow-[4px_4px_0_var(--color-sol)] hover:bg-pulse-deep">
                  <LineaPulso className="h-6 w-12" vivo={false} /> Ver mi campaña
                </Link>
                <div className="flex items-center justify-center gap-4 text-sm text-night-soft">
                  {modo === "vivo" && cuenta !== null && cuenta > 0 && <span aria-live="polite">Te llevamos en {cuenta} s</span>}
                  {modo !== "repeticion" && (
                    <button type="button" onClick={repetir} className="min-h-12 px-2 font-semibold underline underline-offset-4 hover:text-night-ink">Repetir la pelea</button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </MotionConfig>
  );
}

function Titulo({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 font-display text-lg font-bold text-night-ink">{children}</h2>;
}

// ---------------- Cabecera y fases ----------------

function Cabecera({ s, pelea, modo, embed }: { s: EstadoGuerra; pelea: Pelea | null; modo: string; embed: boolean }) {
  const { pct, faltan } = progreso(s);
  const actual = indiceFase(s.entrega ? "lista" : s.etapa);
  const fallida = s.estado === "fallida";
  const min = Math.floor(faltan / 60), seg = faltan % 60;
  const enVivo = modo === "vivo" && !s.entrega && !fallida;
  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-night-line bg-night/90 backdrop-blur">
      {!embed && <div className="mx-auto flex max-w-[1400px] items-center gap-3 px-4 pb-2 lg:px-6">
        <Logo oscuro />
        {enVivo && (
          <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-pulse-deep px-2.5 py-0.5 max-sm:h-5 max-sm:px-[7px] text-xs font-bold text-white">
            <span className="beat inline-block h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" /><span className="max-sm:sr-only">En vivo</span>
          </span>
        )}
        <div className="ml-auto flex min-w-0 items-center gap-2.5">
          {pelea && (
            <div className="min-w-0 text-right leading-tight">
              <p className="truncate font-display text-sm font-bold">{pelea.negocio.nombre}</p>
              <p className="truncate text-xs text-night-soft">{pelea.negocio.producto} a {pelea.negocio.precio}</p>
            </div>
          )}
          {pelea?.foto && <img src={pelea.foto} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-xl bg-white object-contain p-0.5" />}
        </div>
      </div>}
      <div className="mx-auto max-w-[1400px] px-4 pb-2.5 lg:px-6">
        <ol className="grid grid-cols-6 gap-1" aria-label="Fases de la pelea">
          {FASES.map((f, i) => {
            const hecha = i < actual, ahora = i === actual && !fallida, parada = fallida && i === actual;
            return (
              <li key={f.id} aria-current={ahora ? "step" : undefined}
                className={`min-w-0 text-center text-[11px] font-semibold leading-none max-[379px]:text-[10px] max-[379px]:tracking-tight sm:text-xs ${ahora ? "text-night-ink" : parada ? "text-pulse" : hecha ? "text-night-soft" : "text-night-soft/60"}`}>
                <span className={`mb-1.5 block h-1.5 rounded-full ${ahora ? "beat bg-pulse" : parada ? "bg-pulse/40" : hecha ? "bg-night-soft" : "bg-night-line"}`} aria-hidden="true" />
                <span className="block truncate">{f.nombre}</span>
                <span className="sr-only">{hecha ? ", hecho" : ahora ? ", ahora" : parada ? ", se detuvo aquí" : ""}</span>
              </li>
            );
          })}
        </ol>
        <p className="mt-1.5 flex items-center justify-between text-xs text-night-soft">
          <span className="sr-only" role="progressbar" aria-label="Avance de la pelea" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)} />
          <span>{s.entrega ? "Terminó la pelea" : fallida ? "Pelea detenida" : `Va en ${Math.round(pct * 100)} %`}</span>
          <span className="tabular-nums">{s.entrega ? "¡Lista!" : fallida ? "" : `Faltan ~${min ? `${min} min ` : ""}${seg} s`}</span>
        </p>
      </div>
    </header>
  );
}

// ---------------- El ring (héroe) ----------------

function Ring({ s, pelea, id, letra }: { s: EstadoGuerra; pelea: Pelea | null; id: string; letra: Letra }) {
  const lista = !!s.entrega;
  const duelo = s.duelo && !lista && ((s.estado === "ronda1" && s.duelo.ronda === 1) || (s.estado === "final" && s.duelo.ronda === 3)) ? s.duelo : undefined;
  const clave = lista ? "fin" : duelo ? `d-${duelo.ronda}-${duelo.a}-${duelo.b}-${duelo.jurado}` : `f-${s.etapa}`;
  return (
    <section aria-label="Lo que pasa ahora" aria-live="polite" className="relative">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={clave} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25 }}>
          {lista ? <Revelacion s={s} pelea={pelea} id={id} letra={letra} />
            : duelo ? <Duelo s={s} letra={letra} />
            : <Anuncio s={s} pelea={pelea} id={id} letra={letra} />}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}

/** Lo último que dijo el equipo (sin votos ni puntajes): la voz en off de la transmisión. */
const ultimoDicho = (eventos: Evento[]) =>
  eventos.findLast((e) => e.tipo !== "voto" && e.tipo !== "duelo" && e.tipo !== "elo.actualizado" && e.tipo !== "enjambre.progreso");

function Anuncio({ s, pelea, id, letra }: { s: EstadoGuerra; pelea: Pelea | null; id: string; letra: Letra }) {
  const distrito = pelea?.negocio.distrito ?? "tu barrio";
  const camps = Object.values(s.campanas);
  const finalistas = camps.filter((c) => c.estado !== "eliminada");
  const dicho = ultimoDicho(s.eventos);
  const agenciaFinal = pelea?.plan === "agencia" && s.etapa === "final" && s.enjambre;

  const textos: Partial<Record<string, { agente: Agente; titular: string }>> = {
    creada: { agente: "orquestador", titular: "Don Pulso arma el equipo" },
    investigando: { agente: "investigadora", titular: `Invés busca a tu competencia en ${distrito}` },
    casting: { agente: "casting", titular: `Cata elige a tus compradores de ${distrito}` },
    creando: { agente: "creativo", titular: "Los Creativos arman 6 campañas" },
    ronda1: { agente: "jurado", titular: "Empieza la primera ronda" },
    refinando: { agente: "refinador", titular: `Refi mejora a las ${finalistas.length || 3} finalistas` },
    final: { agente: agenciaFinal ? "enjambre" : "jurado", titular: agenciaFinal ? "El enjambre opina" : "Se viene la final" },
    diseñando: { agente: "disenador", titular: "Dani diseña tus piezas" },
    revisando: { agente: "revisor", titular: "Revi revisa cada pieza" },
  };
  const t = textos[s.etapa] ?? textos.creada!;
  const p = PERSONAJES[t.agente];

  return (
    <div className="ring rounded-[26px] p-4 sm:p-6">
      <p className="flex items-center gap-2 text-sm text-night-soft">
        <Avatar agente={t.agente} size={28} />
        <span><span className="font-semibold" style={{ color: p.color }}>{p.nombre}</span>{p.rol && `, ${p.rol}`}</span>
      </p>
      <h1 className="letrero font-poster mt-3 text-balance text-[2.6rem] !leading-[1.02] sm:text-6xl">{t.titular}</h1>

      {s.etapa === "investigando" || s.etapa === "creada" ? (
        <ul className="mt-4 space-y-2">
          {s.hallazgos.slice(-3).map((h, i) => (
            <motion.li key={`${s.hallazgos.length}-${i}`} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
              className="border-l-4 border-sol pl-3 text-[15px] leading-snug">
              {h.texto}
              {h.fuente?.url && <span className="block truncate text-xs text-night-soft">{fuenteCorta(h.fuente)}</span>}
            </motion.li>
          ))}
          {!s.hallazgos.length && <EsperaLinea texto="Mirando precios, reseñas y cómo hablan en el barrio…" />}
        </ul>
      ) : s.etapa === "casting" ? (
        <ul className="mt-4 flex flex-wrap gap-2">
          {Object.values(s.jurados).map((j) => (
            <motion.li key={j.id} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              className="flex items-center gap-2 rounded-full bg-night py-1 pl-1 pr-3 text-sm">
              <Avatar color={j.color} inicial={j.nombre[0]} size={28} />
              <span>{j.nombre.split(" ")[0]}, {j.edad}</span>
            </motion.li>
          ))}
          {!Object.keys(s.jurados).length && <EsperaLinea texto="Buscando gente real de la zona…" />}
        </ul>
      ) : s.etapa === "creando" ? (
        <>
          <p className="mt-3 font-display text-lg font-bold"><span className="tabular-nums">{camps.length}</span> de 6 listas</p>
          <ul className="mt-2 space-y-1.5">
            {camps.slice(-3).map((c) => (
              <motion.li key={c.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="flex items-baseline gap-2 text-[15px]">
                <span className="font-poster text-xl text-sol">{letra(c.id)}</span><span className="leading-snug">{c.titular}</span>
              </motion.li>
            ))}
          </ul>
        </>
      ) : s.etapa === "refinando" ? (
        <ul className="mt-4 space-y-2">
          {finalistas.map((c) => (
            <li key={c.id} className="flex items-baseline gap-2 text-[15px]">
              <span className="font-poster text-xl text-sol">{letra(c.id)}</span>
              <span className="leading-snug">{c.titular}{c.cambios?.[0] && <span className="block text-sm text-night-soft">{c.cambios[0]}</span>}</span>
            </li>
          ))}
        </ul>
      ) : agenciaFinal ? (
        <ContadorEnjambre e={s.enjambre!} />
      ) : s.etapa === "diseñando" || s.etapa === "revisando" ? (
        <div className="mt-4"><Taller id={id} piezas={s.piezas} /></div>
      ) : null}

      {dicho && s.etapa !== "investigando" && s.etapa !== "refinando" && (
        <p className="mt-4 flex items-start gap-2 border-t border-night-line pt-3 text-sm text-night-soft">
          <LineaPulso className="mt-0.5 h-4 w-8 shrink-0 text-pulse" />
          <span className="line-clamp-2">{sinPrefijo(dicho.mensaje)}</span>
        </p>
      )}
    </div>
  );
}

function EsperaLinea({ texto }: { texto: string }) {
  return (
    <li className="flex items-center gap-3 text-[15px] text-night-soft">
      <LineaPulso className="h-6 w-14 text-sol" /> {texto}
    </li>
  );
}

const fuenteCorta = (f: { titulo?: string; url: string }) => {
  try { return f.titulo || new URL(f.url).hostname; } catch { return f.titulo ?? ""; }
};

function Duelo({ s, letra }: { s: EstadoGuerra; letra: Letra }) {
  const d = s.duelo!;
  const a = s.campanas[d.a], b = s.campanas[d.b];
  const j = s.jurados[d.jurado];
  const voto = s.votos.findLast((v) => v.jurado === d.jurado && v.ronda === d.ronda && ((v.a === d.a && v.b === d.b) || (v.a === d.b && v.b === d.a)));
  const numero = s.votos.filter((v) => v.ronda === d.ronda).length + (voto ? 0 : 1);
  if (!a || !b) return null;
  return (
    <div className="ring rounded-[26px] p-4 sm:p-6">
      <p className="text-center text-sm text-night-soft">{d.ronda === 3 ? "La final" : "Primera ronda"}, duelo {numero}</p>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
        {[a, b].map((c, i) => {
          const gano = voto?.ganadora === c.id, perdio = !!voto && !gano;
          const delta = s.delta[c.id] ?? 0;
          return (
            <motion.div key={c.id}
              animate={{ scale: gano ? 1.03 : perdio ? 0.96 : 1, opacity: perdio ? 0.45 : 1, rotate: gano ? (i ? 1.5 : -1.5) : 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 18 }}
              className={`relative flex flex-col rounded-2xl p-3 ${i ? "order-3" : ""} ${gano ? "bg-pulse text-white shadow-[4px_4px_0_var(--color-sol)]" : "bg-night text-night-ink"}`}>
              <span className="font-poster text-[4.5rem] leading-[0.85] sm:text-8xl">{letra(c.id)}</span>
              <p className="mt-2 line-clamp-4 text-[15px] font-semibold leading-snug">{c.titular}</p>
              <p className={`mt-auto pt-2 text-sm tabular-nums ${gano ? "text-white" : "text-night-soft"}`}>
                <Puntaje valor={c.elo} /> de puntaje
                {voto && delta !== 0 && <span className={`ml-1 font-bold ${delta > 0 ? (gano ? "text-sol" : "text-ok") : ""}`}>{delta > 0 ? `+${delta}` : delta}</span>}
              </p>
              {gano && <LineaPulso key={s.votos.length} className="absolute right-2 top-3 h-6 w-14 text-sol" />}
            </motion.div>
          );
        })}
        <span className="order-2 self-center font-poster text-3xl text-sol">vs</span>
      </div>
      {j && (
        <div className="mt-4 flex items-start gap-3">
          <Avatar color={j.color} inicial={j.nombre[0]} size={44} />
          <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-night-ink px-3.5 py-2.5 text-ink">
            <p className="text-sm font-semibold text-ink-soft">{j.nombre}, {j.edad}, de {j.distrito}</p>
            {voto ? (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <p className="mt-0.5 text-base leading-snug">Me quedo con la <strong className="text-pulse-deep">{letra(voto.ganadora)}</strong>. {voto.razon}</p>
                <p className="mt-1.5 text-sm text-ink-soft">Se basa en: {voto.evidencia}</p>
              </motion.div>
            ) : (
              <p className="flex items-center gap-1.5 py-2" aria-label={`${j.nombre} está pensando`}>
                {[0, 1, 2].map((i) => <motion.span key={i} className="h-2.5 w-2.5 rounded-full bg-ink-soft" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }} />)}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Revelacion({ s, pelea, id, letra }: { s: EstadoGuerra; pelea: Pelea | null; id: string; letra: Letra }) {
  const g = s.campanas[s.entrega!.ganadora];
  if (!g) return null;
  const compradores = pelea?.plan === "agencia" && s.enjambre ? s.enjambre.total : Object.keys(s.jurados).length;
  const paso = (i: number) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.25 + i * 0.25, type: "spring" as const, damping: 18 } });
  return (
    <div className="cartel-ganadora relative overflow-hidden rounded-[26px] bg-pulse p-5 text-white sm:p-7">
      <motion.p initial={{ scale: 2.4, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: -4, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 14 }}
        className="font-poster inline-block origin-left rounded-lg bg-sol px-3 pb-1 pt-2 text-[2.4rem] text-ink sm:text-6xl">
        Ganó la {letra(g.id)}
      </motion.p>
      <motion.h1 {...paso(1)} className="font-poster mt-4 text-balance text-[2.9rem] sm:text-7xl">{g.titular}</motion.h1>
      <motion.div {...paso(2)} className="mt-4 flex items-end gap-4">
        {s.piezas.post?.at(-1)?.estado === "aprobada" && (
          <img src={`/api/peleas/${id}/pieza/post`} width={1080} height={1080} alt={`Post de la campaña ganadora: ${g.titular}`}
            className="w-28 shrink-0 rotate-[-3deg] rounded-lg border-4 border-white bg-white shadow-cartel sm:w-36" />
        )}
        <div>
          <p className="font-poster text-5xl leading-none tabular-nums text-sol"><Puntaje valor={g.elo} /></p>
          <p className="mt-1 text-[15px] font-semibold leading-snug">de puntaje. Ganó frente a {compradores} compradores de {pelea?.negocio.distrito ?? "tu barrio"}.</p>
        </div>
      </motion.div>
      <motion.div {...paso(3)}><LineaPulso className="mt-3 h-8 w-full text-white" /></motion.div>
    </div>
  );
}

// ---------------- Tablero ----------------

function Puntaje({ valor }: { valor: number }) {
  const mv = useMotionValue(valor);
  const txt = useTransform(mv, (v) => Math.round(v).toString());
  useEffect(() => { const c = animate(mv, valor, { duration: 0.9, ease: "easeOut" }); return c.stop; }, [mv, valor]);
  return <motion.span className="tabular-nums">{txt}</motion.span>;
}

function Tablero({ s, letra }: { s: EstadoGuerra; letra: Letra }) {
  const orden = ordenTablero(s);
  const titulo = s.etapa === "final" ? "La final" : "Tablero de puntajes";
  if (!orden.length) {
    return (
      <section aria-label={titulo}>
        <Titulo>{titulo}</Titulo>
        <div className="space-y-2">{[0, 1, 2].map((i) => <Esqueleto key={i} noche className="h-16" />)}</div>
        <p className="mt-2 text-sm text-night-soft">Aquí aparecen las campañas cuando los Creativos las presenten.</p>
      </section>
    );
  }
  const lider = orden.find((c) => c.estado !== "eliminada");
  return (
    <section aria-label={titulo}>
      <Titulo>{titulo}</Titulo>
      <LayoutGroup>
        <ol className="space-y-2" aria-label="Campañas ordenadas por puntaje">
          {orden.map((c, i) => (
            <FilaCampana key={c.id} c={c} letra={letra(c.id)} puesto={i + 1} delta={s.delta[c.id] ?? 0}
              lider={c.id === lider?.id && (c.elo > 1000 || !!s.entrega)} ganadora={s.entrega?.ganadora === c.id} />
          ))}
        </ol>
      </LayoutGroup>
    </section>
  );
}

function FilaCampana({ c, letra, puesto, lider, delta, ganadora }: {
  c: Campana; letra: string; puesto: number; lider: boolean; delta: number; ganadora: boolean;
}) {
  const fuera = c.estado === "eliminada";
  const destacada = ganadora || lider;
  return (
    <motion.li layout transition={{ type: "spring", stiffness: 260, damping: 28 }}
      className={`relative flex items-center gap-3 rounded-2xl px-3 py-2.5 ${fuera ? "bg-night-2/40 opacity-50" : destacada ? "bg-pulse text-white shadow-[3px_3px_0_var(--color-sol)]" : "bg-night-2"}`}
      aria-label={`Campaña ${letra}, puesto ${puesto}, puntaje ${Math.round(c.elo)}${fuera ? ", eliminada" : ""}${ganadora ? ", ganadora" : ""}`}>
      <span className={`font-poster grid h-11 w-11 shrink-0 place-items-center rounded-xl text-2xl ${destacada ? "bg-white text-pulse" : fuera ? "bg-night-line text-night-soft" : "bg-night text-night-ink"}`}>
        {letra}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`line-clamp-2 text-[15px] font-semibold leading-snug ${fuera ? "line-through decoration-2" : ""}`}>{c.titular}</p>
        <p className={`truncate text-xs ${destacada ? "text-white/85" : c.cambios?.length && !fuera ? "text-sol" : "text-night-soft"}`}>
          {fuera ? "Fuera de la pelea" : ganadora ? "Ganadora" : c.cambios?.length ? `Mejorada: ${c.cambios[0]}` : `${ESTILOS[c.estilo] ?? c.estilo}, de ${c.creativo}`}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="flex items-center justify-end gap-1.5 font-display text-xl font-extrabold leading-none">
          {destacada && !fuera && <span className="beat inline-block h-2 w-2 rounded-full bg-sol" aria-hidden="true" />}
          <Puntaje valor={c.elo} />
        </p>
        <AnimatePresence mode="popLayout">
          {delta !== 0 && !fuera ? (
            <motion.p key={`${c.elo}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className={`mt-0.5 text-xs font-bold tabular-nums ${delta > 0 ? (destacada ? "text-sol" : "text-ok") : destacada ? "text-white/80" : "text-night-soft"}`}>
              {delta > 0 ? `sube ${delta}` : `baja ${-delta}`}
            </motion.p>
          ) : <p className={`mt-0.5 text-xs ${destacada ? "text-white/80" : "text-night-soft"}`}>puntaje</p>}
        </AnimatePresence>
      </div>
    </motion.li>
  );
}

// ---------------- Equipo: ticker y línea de tiempo ----------------

export function Avatar({ agente, color, inicial, size = 40 }: { agente?: Agente; color?: string; inicial?: string; size?: number }) {
  const p = agente ? PERSONAJES[agente] : undefined;
  return (
    <span className="grid shrink-0 place-items-center rounded-full font-display font-bold text-white"
      style={{ width: size, height: size, background: color ?? p?.color, fontSize: size * 0.42 }} aria-hidden="true">
      {inicial ?? p?.inicial}
    </span>
  );
}

const delEquipo = (eventos: Evento[]) => {
  // Votos y puntajes van al ring y al jurado; aquí lo que cuenta cada agente.
  const ultimoEnjambre = eventos.findLast((e) => e.tipo === "enjambre.progreso")?.id;
  return eventos.filter((e) => e.tipo !== "elo.actualizado" && e.tipo !== "duelo" && e.tipo !== "voto"
    && (e.tipo !== "enjambre.progreso" || e.id === ultimoEnjambre));
};

function Ticker({ eventos, onVerTodo }: { eventos: Evento[]; onVerTodo: () => void }) {
  const ultimos = delEquipo(eventos).slice(-3).reverse();
  if (!ultimos.length) return null;
  return (
    <section aria-label="Lo último del equipo" className="lg:hidden">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Lo último del equipo</h2>
        <button type="button" onClick={onVerTodo} className="min-h-12 px-1 text-sm font-semibold text-night-soft underline underline-offset-4 hover:text-night-ink">Ver todo</button>
      </div>
      <ol className="space-y-1">
        <AnimatePresence initial={false} mode="popLayout">
          {ultimos.map((e, i) => {
            const p = PERSONAJES[e.agente] ?? PERSONAJES.orquestador;
            return (
              <motion.li key={e.id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: i ? 0.7 : 1, y: 0 }} exit={{ opacity: 0 }}
                className="flex items-start gap-2.5 py-1">
                <Avatar agente={e.agente} size={28} />
                <p className="line-clamp-3 min-w-0 flex-1 text-[15px] leading-snug">
                  <span className="font-semibold" style={{ color: p.color }}>{p.nombre}: </span>{sinPrefijo(e.mensaje)}
                </p>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
    </section>
  );
}

function LineaTiempo({ eventos }: { eventos: Evento[] }) {
  const visibles = delEquipo(eventos).slice(-40).reverse();
  if (!visibles.length) {
    return (
      <ul className="space-y-3" aria-label="Cargando">
        {[0, 1, 2].map((i) => <li key={i} className="flex gap-3"><Esqueleto noche className="h-9 w-9 rounded-full" /><Esqueleto noche className="h-14 flex-1" /></li>)}
        <li className="pt-1 text-sm text-night-soft">Don Pulso está armando el equipo…</li>
      </ul>
    );
  }
  return (
    <ol className="relative space-y-2 lg:max-h-[calc(100dvh-190px)] lg:overflow-y-auto lg:pr-1" aria-live="polite" aria-relevant="additions">
      <AnimatePresence initial={false}>
        {visibles.map((e) => {
          const p = PERSONAJES[e.agente] ?? PERSONAJES.orquestador;
          const fuente = e.tipo === "investigacion.hallazgo" ? (e.datos as { hallazgo?: { fuente?: { url: string; titulo: string } } })?.hallazgo?.fuente : undefined;
          const rechazo = e.tipo === "revisor.rechazada";
          return (
            <motion.li key={e.id} layout initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}
              className={`flex gap-3 rounded-2xl p-3 ${rechazo ? "bg-pulse/15 ring-1 ring-pulse/60" : "bg-night-2/80"}`}>
              <Avatar agente={e.agente} size={34} />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate"><span className="font-semibold" style={{ color: p.color }}>{p.nombre}</span>{p.rol && <span className="text-night-soft">, {p.rol}</span>}</span>
                  <time className="shrink-0 text-xs tabular-nums text-night-soft/80" dateTime={e.hora}>
                    {new Date(e.hora).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  </time>
                </p>
                <p className="mt-0.5 text-[15px] leading-snug">{sinPrefijo(e.mensaje)}</p>
                {fuente?.url && (
                  <a href={fuente.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 max-w-full items-center truncate text-xs text-night-soft underline underline-offset-2 hover:text-night-ink">
                    Fuente: {fuenteCorta(fuente)}
                  </a>
                )}
              </div>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ol>
  );
}

// ---------------- Piezas y Revisora ----------------

function Taller({ id, piezas }: { id: string; piezas: EstadoGuerra["piezas"] }) {
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {FORMATOS.map((f) => piezas[f.id]?.length
        ? <PiezaEnRevision key={f.id} id={id} formato={f.id} nombre={f.nombre} intentos={piezas[f.id]!} />
        : <Esqueleto key={f.id} noche className="aspect-[4/5]" />)}
    </div>
  );
}

function PiezaEnRevision({ id, formato, nombre, intentos }: { id: string; formato: Formato; nombre: string; intentos: IntentoPieza[] }) {
  const ultima = intentos.at(-1)!;
  const rechazada = intentos.findLast((x) => x.estado === "rechazada");
  const viendoRechazo = ultima.estado === "rechazada";
  return (
    <figure className="min-w-0">
      <div className={`relative overflow-hidden rounded-xl bg-night ${ultima.estado === "aprobada" ? "ring-2 ring-ok" : viendoRechazo ? "ring-2 ring-pulse" : "ring-1 ring-night-line"}`} style={{ aspectRatio: "4 / 5" }}>
        <AnimatePresence mode="wait">
          <motion.img key={ultima.intento} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            src={`/api/peleas/${id}/pieza/${formato}?intento=${ultima.intento}`} alt={`${nombre}, versión ${ultima.intento}${viendoRechazo ? ", rechazada" : ""}`}
            className={`h-full w-full object-contain ${viendoRechazo ? "opacity-50" : ""}`} />
        </AnimatePresence>
        {viendoRechazo && (
          <motion.span initial={{ scale: 2.2, opacity: 0, rotate: 0 }} animate={{ scale: 1, opacity: 1, rotate: -12 }} transition={{ type: "spring", damping: 11 }}
            className="font-poster absolute inset-x-2 top-[40%] rounded-md border-4 border-pulse bg-white/90 py-1 text-center text-xl text-pulse">
            Rechazada
          </motion.span>
        )}
        {ultima.estado === "aprobada" && (
          <span className="absolute right-1.5 top-1.5 rounded-full bg-[#14804a] px-2 py-0.5 text-xs font-bold text-white">Aprobada</span>
        )}
        {ultima.estado === "pendiente" && <span className="absolute inset-x-0 bottom-0 h-1 animate-pulse bg-sol" aria-hidden="true" />}
        {rechazada && !viendoRechazo && (
          <span className="absolute bottom-1.5 left-1.5 w-2/5 overflow-hidden rounded-md border-2 border-pulse bg-night">
            <img src={`/api/peleas/${id}/pieza/${formato}?intento=${rechazada.intento}`} alt={`${nombre}, versión rechazada`} className="w-full opacity-60" />
            <span className="font-poster absolute inset-x-0 top-1/2 -translate-y-1/2 rotate-[-12deg] bg-pulse text-center text-[10px] text-white">Rechazada</span>
          </span>
        )}
      </div>
      <figcaption className="mt-1.5 px-0.5 text-sm">
        <span className="font-semibold">{nombre}</span>
        {rechazada ? (
          <span className={`mt-0.5 block text-xs leading-snug ${viendoRechazo ? "text-pulse" : "text-night-soft"}`}>
            {viendoRechazo ? "Revi la rechazó: " : "Corregida. Antes: "}{rechazada.motivo}
          </span>
        ) : ultima.estado === "pendiente" ? <span className="block text-xs text-night-soft">Revi la está mirando…</span> : null}
      </figcaption>
    </figure>
  );
}

// ---------------- Jurado ----------------

function PanelJurado({ s, letra, segmentos }: { s: EstadoGuerra; letra: Letra; segmentos: { id: string; nombre: string }[] }) {
  const [seg, setSeg] = useState<string>("todos");
  const jurados = Object.values(s.jurados).filter((j) => seg === "todos" || j.segmento === seg);
  const votos = [...s.votos].reverse().filter((v) => seg === "todos" || (v.segmento ?? s.jurados[v.jurado]?.segmento) === seg);
  if (!Object.keys(s.jurados).length) {
    return (
      <div className="space-y-3">
        <Titulo>El jurado</Titulo>
        {[0, 1, 2].map((i) => <Esqueleto key={i} noche className="h-16" />)}
        <p className="text-sm text-night-soft">Cata elegirá a los compradores con lo que encuentre Invés.</p>
      </div>
    );
  }
  return (
    <div>
      {segmentos.length > 0 && (
        <div className="sin-barra -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0" role="radiogroup" aria-label="Ver por grupo de clientes">
          {[{ id: "todos", nombre: "Todos" }, ...segmentos].map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={seg === x.id} onClick={() => setSeg(x.id)}
              className={`min-h-12 shrink-0 rounded-full px-4 text-sm font-semibold ${seg === x.id ? "bg-sol text-ink" : "bg-night-2 text-night-soft hover:text-night-ink"}`}>
              {x.nombre}
            </button>
          ))}
        </div>
      )}
      <Titulo>Lo que van diciendo</Titulo>
      {votos.length === 0 ? (
        <p className="text-sm text-night-soft">Todavía nadie vota. Cada voto llega con su razón y su prueba.</p>
      ) : (
        <ol className="relative space-y-3 lg:max-h-[52dvh] lg:overflow-y-auto lg:pr-1">
          <AnimatePresence initial={false}>
            {votos.slice(0, 30).map((v) => <BurbujaVoto key={`${v.jurado}-${v.a}-${v.b}-${v.ronda}`} v={v} j={s.jurados[v.jurado]} letra={letra} titular={s.campanas[v.ganadora]?.titular} />)}
          </AnimatePresence>
        </ol>
      )}
      <h3 className="mb-2 mt-6 font-display text-lg font-bold">Quiénes votan</h3>
      <ul className="space-y-1.5">
        {jurados.map((j) => <FichaJurado key={j.id} j={j} votos={s.votos.filter((v) => v.jurado === j.id).length} />)}
      </ul>
    </div>
  );
}

function FichaJurado({ j, votos }: { j: Jurado; votos: number }) {
  return (
    <li className="rounded-2xl bg-night-2">
      <details className="group">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-3 py-2">
          <Avatar color={j.color} inicial={j.nombre[0]} size={32} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{j.nombre}, {j.edad} <span className="font-normal text-night-soft">de {j.distrito}</span></span>
            <span className="block truncate text-xs text-night-soft">{j.perfil}</span>
          </span>
          {votos > 0 && <span className="shrink-0 text-xs text-night-soft">{votos} {votos === 1 ? "voto" : "votos"}</span>}
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-night-soft transition group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </summary>
        <div className="space-y-1 px-3 pb-3 text-sm">
          <p>Valora: {j.valora}</p>
          <p>No le gusta: {j.rechaza}</p>
          <p className="border-l-2 border-sol pl-2 text-night-soft">
            Se basa en: “{j.evidencia.texto}”
            {j.evidencia.fuente?.url && <> <a className="underline" href={j.evidencia.fuente.url} target="_blank" rel="noreferrer">ver fuente</a></>}
          </p>
        </div>
      </details>
    </li>
  );
}

function BurbujaVoto({ v, j, letra, titular }: { v: Voto; j?: Jurado; letra: Letra; titular?: string }) {
  return (
    <motion.li layout initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} className="flex items-start gap-2.5">
      <Avatar color={j?.color ?? "#3b82f6"} inicial={j?.nombre[0] ?? "J"} size={32} />
      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-night-2 px-3 py-2">
        <p className="text-xs text-night-soft">
          <span className="font-semibold text-night-ink">{j?.nombre ?? "Jurado"}</span> eligió <span className="font-bold text-sol">{letra(v.ganadora)}</span> sobre {letra(v.ganadora === v.a ? v.b : v.a)}
          {v.ronda === 3 && ", en la final"}
        </p>
        <p className="mt-0.5 text-[15px] leading-snug">“{v.razon}”</p>
        <p className="mt-1 text-xs text-night-soft">Se basa en: {v.evidencia}</p>
        {titular && <p className="sr-only">Campaña elegida: {titular}</p>}
      </div>
    </motion.li>
  );
}

// ---------------- Enjambre (Agencia) ----------------

function ContadorEnjambre({ e }: { e: NonNullable<EstadoGuerra["enjambre"]> }) {
  return (
    <div className="mt-3" aria-live="polite">
      <p className="text-night-soft">
        <span className="font-poster text-6xl tabular-nums text-night-ink">{e.evaluados}</span> de {e.total} opinaron
      </p>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-night">
        <motion.div className="h-full bg-sol" animate={{ width: `${(e.evaluados / Math.max(1, e.total)) * 100}%` }} />
      </div>
    </div>
  );
}

function Enjambre({ s, letra, segmentos }: { s: EstadoGuerra; letra: Letra; segmentos?: { id: string; nombre: string; peso: number }[] }) {
  const e = s.enjambre;
  return (
    <div className="mb-6 rounded-[22px] bg-night-2 p-4">
      <h2 className="font-display text-lg font-bold">El enjambre</h2>
      {e ? (
        <>
          <ContadorEnjambre e={e} />
          <div className="mt-4"><MapaCalor oscuro celdas={e.celdas} segmentos={segmentos} campanas={s.campanas} letra={letra} /></div>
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
