import Link from "next/link";

const TRAZO = "M2 20h22l6-12 8 26 9-30 7 22h44";

/** Línea de latido. `vivo` la hace correr (cargas, campaña que sube). */
export function LineaPulso({ vivo = true, className = "", color = "currentColor" }: { vivo?: boolean; className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 100 40" className={className} aria-hidden="true" fill="none">
      <path d={TRAZO} stroke={color} strokeOpacity={vivo ? 0.18 : 1} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {vivo && (
        <path d={TRAZO} stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
          className="pulse-trace" style={{ ["--len" as string]: 140 }} />
      )}
    </svg>
  );
}

export function Logo({ oscuro = false }: { oscuro?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2 min-h-11 rounded-xl pr-2" aria-label="Pulso, ir al inicio">
      <svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#ff2d7a" />
        <path d="M8 34h12l4-9 6 20 6-28 5 17h15" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className={`font-display text-xl font-extrabold tracking-tight ${oscuro ? "text-night-ink" : "text-ink"}`}>pulso</span>
    </Link>
  );
}

export function Esqueleto({ className = "", noche = false }: { className?: string; noche?: boolean }) {
  return <div className={`${noche ? "skeleton-night" : "skeleton"} ${className}`} aria-hidden="true" />;
}

/** Pantalla de error en lenguaje humano, siempre con una salida. */
export function Aviso({ titulo, texto, accion, onAccion, href, oscuro = false }: {
  titulo: string; texto: string; accion: string; onAccion?: () => void; href?: string; oscuro?: boolean;
}) {
  const btn = "inline-flex min-h-12 items-center justify-center rounded-2xl bg-pulse px-6 font-semibold text-white shadow-lift hover:bg-pulse-deep";
  return (
    <div role="alert" className={`mx-auto max-w-md rounded-3xl p-6 text-center ${oscuro ? "bg-night-2 text-night-ink" : "bg-card shadow-soft"}`}>
      <LineaPulso vivo={false} className="mx-auto mb-3 h-8 w-20 text-off" />
      <h2 className="text-xl font-bold">{titulo}</h2>
      <p className={`mt-2 ${oscuro ? "text-night-soft" : "text-ink-soft"}`}>{texto}</p>
      <div className="mt-5">
        {href ? <Link href={href} className={btn}>{accion}</Link> : <button type="button" onClick={onAccion} className={btn}>{accion}</button>}
      </div>
    </div>
  );
}
