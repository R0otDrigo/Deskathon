"use client";

import { useEffect } from "react";
import { Aviso } from "@/components/ui";

// Ningún error deja la pantalla en blanco: mensaje humano y reintento.
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="grid flex-1 place-items-center p-5">
      <Aviso titulo="Algo se trabó en esta pantalla" texto="Tu campaña sigue guardada. Prueba otra vez y, si no carga, vuelve al inicio." accion="Probar otra vez" onAccion={retry} />
    </main>
  );
}
