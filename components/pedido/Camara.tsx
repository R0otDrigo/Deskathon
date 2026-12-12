"use client";
/* eslint-disable @next/next/no-img-element -- miniatura local del ejemplo */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { LineaPulso } from "@/components/ui";

type Estado = "abriendo" | "lista" | "permiso" | "sin";

/** Visor de cámara a pantalla completa. Si no hay cámara (permiso, http, sin equipo) cae a subir foto. */
export default function Camara({ arriba, error, onFoto, onEjemplo }: {
  arriba: React.ReactNode; error: string; onFoto: (f: File) => void; onEjemplo: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<Estado>("abriendo");
  const [intento, setIntento] = useState(0);
  const [flash, setFlash] = useState(0);

  useEffect(() => {
    let vivo = true;
    let flujo: MediaStream | null = null;
    (async () => {
      // getUserMedia solo existe en https o localhost; en http por IP local no hay.
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error("sin");
      flujo = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
      });
      if (!vivo) return;
      if (video.current) { video.current.srcObject = flujo; await video.current.play().catch(() => {}); }
      setEstado("lista");
    })().catch((e) => {
      if (vivo) setEstado(e instanceof DOMException && e.name === "NotAllowedError" ? "permiso" : "sin");
    });
    return () => { vivo = false; flujo?.getTracks().forEach((t) => t.stop()); };
  }, [intento]);

  function disparar() {
    const v = video.current;
    if (!v?.videoWidth) return;
    navigator.vibrate?.(18);
    setFlash((f) => f + 1);
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    // Dejamos ver el flash antes de pasar a la hoja.
    c.toBlob((b) => b && setTimeout(() => onFoto(new File([b], "foto.jpg", { type: "image/jpeg" })), 160), "image/jpeg", 0.92);
  }

  const elegir = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFoto(f); };
  const sinCamara = estado === "permiso" || estado === "sin";
  const redondo = "grid h-14 w-14 place-items-center rounded-full border-2 border-white/25 bg-white/10 transition-transform active:scale-95";

  return (
    <div className="flex h-full flex-col bg-ink text-white">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={video} playsInline muted autoPlay aria-label="Vista de la cámara"
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${estado === "lista" ? "opacity-100" : "opacity-0"}`} />
        <div className="pt-safe absolute inset-x-0 top-0 z-10 px-3">{arriba}</div>

        {estado === "lista" && (
          <div className="pointer-events-none absolute inset-x-7 bottom-8 top-24" aria-hidden="true">
            <span className="absolute left-0 top-0 h-11 w-11 rounded-tl-2xl border-l-[5px] border-t-[5px] border-sol" />
            <span className="absolute right-0 top-0 h-11 w-11 rounded-tr-2xl border-r-[5px] border-t-[5px] border-sol" />
            <span className="absolute bottom-0 left-0 h-11 w-11 rounded-bl-2xl border-b-[5px] border-l-[5px] border-sol" />
            <span className="absolute bottom-0 right-0 h-11 w-11 rounded-br-2xl border-b-[5px] border-r-[5px] border-sol" />
            <p className="absolute left-1/2 top-4 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink/75 px-4 py-1.5 text-[15px] font-semibold backdrop-blur">
              Pon tu producto al centro
            </p>
          </div>
        )}

        {estado === "abriendo" && (
          <div className="absolute inset-0 grid place-items-center" role="status">
            <div className="text-center">
              <LineaPulso className="mx-auto h-10 w-24 text-pulse" />
              <p className="mt-2 font-semibold text-night-soft">Abriendo la cámara…</p>
            </div>
          </div>
        )}

        {sinCamara && (
          <div className="absolute inset-0 flex flex-col justify-end px-6 pb-8 pt-28">
            <p className="font-poster text-[3.6rem] uppercase text-white">Seis campañas pelean por tu producto</p>
            <p className="mt-4 w-fit -rotate-2 bg-sol px-3 py-1 text-lg font-extrabold text-ink shadow-[4px_4px_0_var(--color-pulse)]">
              Activa la cámara o sube una foto
            </p>
            <p className="mt-5 max-w-sm text-lg leading-snug text-night-ink">
              {estado === "permiso"
                ? "No nos diste permiso para usar la cámara. Puedes darlo en tu navegador o tomar la foto con el botón rosado."
                : "Toca el botón rosado para tomar la foto con tu celular, o elige una de tu galería."}
            </p>
            {estado === "permiso" && (
              <button type="button" onClick={() => { setEstado("abriendo"); setIntento((i) => i + 1); }}
                className="mt-4 min-h-12 w-fit rounded-full border-2 border-white/30 px-5 font-semibold hover:border-white">
                Volver a intentar con la cámara
              </button>
            )}
          </div>
        )}

        {flash > 0 && (
          <motion.div key={flash} aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 bg-white"
            initial={{ opacity: 0.95 }} animate={{ opacity: 0 }} transition={{ duration: 0.35 }} />
        )}
      </div>

      <div className="pb-safe bg-ink px-5 pt-4">
        {error && <p role="alert" className="mb-3 rounded-2xl bg-pulse-soft px-4 py-2.5 text-center font-semibold text-pulse-deep">{error}</p>}
        <div className="grid grid-cols-3 items-start">
          <label className="flex cursor-pointer flex-col items-center gap-1.5 justify-self-start text-sm font-semibold text-night-ink focus-within:[&>span]:outline focus-within:[&>span]:outline-3 focus-within:[&>span]:outline-pulse">
            <input type="file" accept="image/*" className="sr-only" onChange={elegir} />
            <span className={redondo} aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" /><path d="m4 18 5-5 4 4 3-3 4 4" strokeLinejoin="round" />
              </svg>
            </span>
            Galería
          </label>

          {estado === "lista" ? (
            <button type="button" onClick={disparar} aria-label="Tomar foto"
              className="grid h-[84px] w-[84px] place-items-center justify-self-center rounded-full border-[5px] border-white transition-transform active:scale-90">
              <span className="h-[62px] w-[62px] rounded-full bg-pulse" />
            </button>
          ) : (
            <label aria-label="Tomar foto" className="grid h-[84px] w-[84px] cursor-pointer place-items-center justify-self-center rounded-full border-[5px] border-white transition-transform focus-within:outline focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-pulse active:scale-90">
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={elegir} aria-label="Tomar foto" />
              <span className="grid h-[62px] w-[62px] place-items-center rounded-full bg-pulse" aria-hidden="true">
                <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" /><circle cx="12" cy="13" r="3.5" />
                </svg>
              </span>
            </label>
          )}

          <button type="button" onClick={onEjemplo}
            className="flex flex-col items-center gap-1.5 justify-self-end text-center text-sm font-semibold leading-tight text-night-ink">
            <span className={`${redondo} overflow-hidden bg-sol`} aria-hidden="true">
              <img src="/ejemplo/jugo.svg" alt="" className="h-11 w-11 object-contain" />
            </span>
            <span className="w-20">Probar con un ejemplo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
