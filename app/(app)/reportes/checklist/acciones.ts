"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { EMPLEADOS, fallo, idDe, requireRol } from "@/lib/auth";
import { esquemaReporte } from "@/lib/reporte-checklist";

type Resultado = { ok: true; id: number } | { ok: false; mensaje: string };

/** Guarda el header de un reporte resumen de check list (el detalle se calcula al abrirlo). */
export async function crearReporteChecklist(datos: unknown): Promise<Resultado> {
  const { supabase } = await requireRol(...EMPLEADOS);

  const v = esquemaReporte.safeParse(datos);
  if (!v.success) return { ok: false, mensaje: v.error.issues[0]?.message ?? "Datos inválidos." };

  const { data, error } = await supabase.rpc("crear_reporte_checklist", { p_datos: v.data });
  if (error || typeof data !== "number") {
    console.error("[reporte-checklist/crear]", error?.message);
    return { ok: false, mensaje: "No se pudo crear el reporte. Revisa el cliente y las sedes e inténtalo de nuevo." };
  }

  revalidatePath("/reportes/checklist");
  return { ok: true, id: data };
}

/** Elimina un reporte guardado (no toca los check list). Solo admin y supervisor. */
export async function eliminarReporteChecklist(formData: FormData) {
  const { supabase } = await requireRol("admin", "supervisor");
  const id = idDe(formData, "reporte_id");

  const { error } = await supabase.from("reportes_checklist").delete().eq("id", id);
  if (error) fallo("eliminarReporteChecklist", error);

  revalidatePath("/reportes/checklist");
  redirect("/reportes/checklist");
}
