"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { DatosEvento, Evento, Pelea } from "@/lib/types";
import { inicial, reducir, type EstadoGuerra } from "./estado";

type Accion = { tipo: "evento"; e: Evento } | { tipo: "reiniciar" };
const reductor = (s: EstadoGuerra, a: Accion) => (a.tipo === "reiniciar" ? inicial : reducir(s, a.e));

const esFinal = (e: Evento) =>
  e.tipo === "entrega.lista" || (e.tipo === "fase" && (e.datos as DatosEvento["fase"])?.estado === "fallida");

/**
 * Estado del Cuarto de Guerra a partir del stream de eventos.
 * Si la pelea ya terminó al abrir el link, la reproduce acelerada desde el inicio.
 */
export function usePelea(id: string) {
  const [estado, despachar] = useReducer(reductor, inicial);
  const [pelea, setPelea] = useState<Pelea | null>(null);
  const [noExiste, setNoExiste] = useState(false);
  const [modo, setModo] = useState<"cargando" | "vivo" | "repeticion" | "repetida">("cargando");
  const [cortes, setCortes] = useState(0);
  const recibidos = useRef<Evento[]>([]);   // todo lo que llegó del servidor
  const tocados = useRef(0);                 // cuántos de `recibidos` ya se mostraron
  const terminal = useRef(false);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fuente = useRef<EventSource | null>(null);
  const modoRef = useRef(modo);
  const velocidad = useRef(6);

  // Muestra lo pendiente: de golpe en vivo, con pausas en repetición.
  const avanzar = useCallback(() => {
    if (reloj.current) return;
    const paso = () => {
      reloj.current = null;
      const cola = recibidos.current;
      if (tocados.current >= cola.length) return;
      if (modoRef.current !== "repeticion") {
        // shortcut: en vivo todo lo pendiente entra de una vez; si el servidor manda ráfagas se ven juntas.
        while (tocados.current < cola.length) despachar({ tipo: "evento", e: cola[tocados.current++] });
        return;
      }
      const e = cola[tocados.current++];
      despachar({ tipo: "evento", e });
      const sig = cola[tocados.current];
      if (!sig) {
        if (terminal.current) { modoRef.current = "repetida"; setModo("repetida"); }
        return;
      }
      const real = new Date(sig.hora).getTime() - new Date(e.hora).getTime();
      const ms = Math.min(1100, Math.max(90, (Number.isFinite(real) ? real : 400) / velocidad.current));
      reloj.current = setTimeout(paso, ms);
    };
    reloj.current = setTimeout(paso, 0);
  }, []);

  const conectar = useCallback(() => {
   const abrir = () => {
    fuente.current?.close();
    const desde = recibidos.current.at(-1)?.id ?? 0;
    const es = new EventSource(`/api/peleas/${id}/stream?desde=${desde}`);
    fuente.current = es;
    es.onmessage = (m) => {
      let e: Evento;
      try { e = JSON.parse(m.data); } catch { return; }
      if (e.id <= (recibidos.current.at(-1)?.id ?? 0)) return;
      recibidos.current.push(e);
      setCortes(0);
      if (esFinal(e)) terminal.current = true;
      avanzar();
    };
    es.onerror = () => {
      es.close();
      if (terminal.current || fuente.current !== es) return;
      // Se cortó sin terminar: reconectamos desde el último evento recibido.
      setCortes((c) => c + 1);
      setTimeout(() => { if (fuente.current === es) abrir(); }, 1500);
    };
   };
   abrir();
  }, [id, avanzar]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      let m: "vivo" | "repeticion" = "vivo";
      try {
        const r = await fetch(`/api/peleas/${id}`, { cache: "no-store" });
        if (r.status === 404) { if (vivo) setNoExiste(true); return; }
        if (r.ok) {
          const p: Pelea = await r.json();
          if (!vivo) return;
          setPelea(p);
          if (p.estado === "lista" || p.estado === "fallida") m = "repeticion";
        }
      } catch { /* sin datos de la pelea: igual intentamos el stream */ }
      if (!vivo) return;
      modoRef.current = m; setModo(m);
      conectar();
    })();
    return () => {
      vivo = false;
      fuente.current?.close(); fuente.current = null;
      if (reloj.current) clearTimeout(reloj.current);
      reloj.current = null;
    };
  }, [id, conectar]);

  /** Vuelve a mostrar la pelea desde el inicio, acelerada. */
  const repetir = useCallback(() => {
    if (reloj.current) clearTimeout(reloj.current);
    reloj.current = null;
    despachar({ tipo: "reiniciar" });
    tocados.current = 0;
    modoRef.current = "repeticion"; setModo("repeticion");
    avanzar();
  }, [avanzar]);

  /** Muestra de golpe todo lo que falta. */
  const saltar = useCallback(() => {
    if (reloj.current) clearTimeout(reloj.current);
    reloj.current = null;
    modoRef.current = "repetida"; setModo("repetida");
    avanzar();
  }, [avanzar]);

  /** Relanza una pelea que falló y sigue escuchando. */
  const reintentar = useCallback(async () => {
    const r = await fetch(`/api/peleas/${id}/reintentar`, { method: "POST" }).catch(() => null);
    if (!r?.ok) return false;
    terminal.current = false;
    modoRef.current = "vivo"; setModo("vivo");
    conectar();
    return true;
  }, [id, conectar]);

  return { estado, pelea, noExiste, modo, cortes, repetir, saltar, reintentar };
}
