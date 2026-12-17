import { notFound } from "next/navigation";
import { requireSesion } from "@/lib/auth";
import { obtenerPdfInspeccion } from "@/lib/pdf/inspeccion-generar";
import { respuestaPdf } from "@/lib/pdf/respuesta";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const inspeccionId = Number(id);
  if (!Number.isInteger(inspeccionId) || inspeccionId <= 0) notFound();

  const { supabase, esEmpleado } = await requireSesion();

  const r = await obtenerPdfInspeccion(supabase, inspeccionId, { guardar: esEmpleado, forzar: esEmpleado && new URL(request.url).searchParams.get("regenerar") === "1" });
  if (!r) notFound();

  return respuestaPdf(r.pdf, `${r.numero}.pdf`, request);
}
