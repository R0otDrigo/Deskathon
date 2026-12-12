import { Suspense } from "react";
import type { Metadata } from "next";
import Resultado from "@/components/resultado/Resultado";
import { getPelea } from "@/lib/store";

export async function generateMetadata({ params }: PageProps<"/resultado/[id]">): Promise<Metadata> {
  const { id } = await params;
  const p = await getPelea(id).catch(() => null);
  const g = p?.campanas.find((c) => c.id === p.ganadora);
  const title = p ? `${p.negocio.nombre}: ${g?.titular ?? "campaña ganadora"}` : "Campaña ganadora";
  const description = p ? `${p.negocio.producto} a ${p.negocio.precio} en ${p.negocio.distrito}. Hecha y probada con Pulso.` : "Hecha y probada con Pulso.";
  const imagen = `/api/peleas/${id}/pieza/post`;
  return {
    title, description,
    openGraph: { title, description, type: "website", images: [{ url: imagen, width: 1080, height: 1080, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [imagen] },
  };
}

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Resultado id={id} />;
}

export default function Page({ params }: PageProps<"/resultado/[id]">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-4xl flex-1 px-5 pt-20"><div className="skeleton h-24" /></main>}>
      <Contenido params={params} />
    </Suspense>
  );
}
