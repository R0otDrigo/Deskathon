import { Aviso } from "@/components/ui";

// Reemplaza el 404 por defecto de Next (en inglés) con un mensaje humano y una salida.
export default function NotFound() {
  return (
    <main className="grid flex-1 place-items-center p-5">
      <Aviso titulo="Esta página no existe" texto="Puede que el link esté incompleto. Empieza una campaña nueva en un par de minutos." accion="Ir al inicio" href="/" />
    </main>
  );
}
