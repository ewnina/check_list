"use server";

import { revalidatePath } from "next/cache";
import { fallo, idDe, requireRol } from "@/lib/auth";

export async function marcarResumenEnviado(formData: FormData) {
  const { supabase } = await requireRol("admin", "supervisor");
  const servicioId = idDe(formData, "servicio_id");

  const { data: s } = await supabase
    .from("servicios")
    .select("estado")
    .eq("id", servicioId)
    .single();
  if (s?.estado !== "terminado") throw new Error("Solo se puede enviar el reporte de un servicio terminado");

  const { error } = await supabase
    .from("servicios")
    .update({ resumen_enviado_at: new Date().toISOString() })
    .eq("id", servicioId);
  if (error) fallo("marcarResumenEnviado", error);

  revalidatePath(`/reportes/${servicioId}`);
  revalidatePath("/reportes");
}
