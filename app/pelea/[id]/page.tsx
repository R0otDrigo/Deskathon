import { Suspense } from "react";
import type { Metadata } from "next";
import CuartoDeGuerra from "@/components/guerra/CuartoDeGuerra";
import { Esqueleto } from "@/components/ui";

export const metadata: Metadata = { title: "Cuarto de Guerra", description: "Mira cómo pelean las campañas frente a compradores de tu barrio." };

async function Contenido({ params, searchParams }: PageProps<"/pelea/[id]">) {
  const { id } = await params;
  return <CuartoDeGuerra id={id} embed={(await searchParams).embed === "1"} />;
}

export default function Page({ params, searchParams }: PageProps<"/pelea/[id]">) {
  return (
    <Suspense fallback={<main className="ecg-paper min-h-dvh p-5"><Esqueleto noche className="mx-auto h-24 max-w-5xl" /></main>}>
      <Contenido params={params} searchParams={searchParams} />
    </Suspense>
  );
}
