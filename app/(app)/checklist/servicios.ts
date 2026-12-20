"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fallo, idDe, rechazar, requireRol } from "@/lib/auth";

/** Crea un servicio independiente a partir de una inspección finalizada con ítems en «No» (o abre el que ya existe). */
export async function crearServicioDesdeInspeccion(formData: FormData) {
  const { supabase } = await requireRol("admin", "supervisor");
  const inspeccionId = idDe(formData, "inspeccion_id");
  const ruta = `/checklist/${inspeccionId}`;

  const { data: insp } = await supabase
    .from("inspecciones")
    .select("id, estado, cliente_id, sede_id, solicitud_id")
    .eq("id", inspeccionId)
    .maybeSingle();
  if (!insp) rechazar("/checklist", "Check list no encontrado.");
  if (insp.estado !== "finalizada") rechazar(ruta, "Solo se puede crear el servicio de una inspección finalizada.");

  const { data: existente } = await supabase.from("servicios").select("id").eq("inspeccion_id", insp.id).limit(1).maybeSingle();
  if (existente) redirect(`/servicios/${existente.id}`);

  const { count, error: eNo } = await supabase
    .from("inspeccion_items")
    .select("id, inspeccion_areas!inner(inspeccion_id, no_aplica)", { count: "exact", head: true })
    .eq("resultado", "no")
    .eq("inspeccion_areas.inspeccion_id", insp.id)
    .eq("inspeccion_areas.no_aplica", false);
  if (eNo) fallo("crearServicioDesdeInspeccion/items", eNo);
  if (!count) rechazar(ruta, "La inspección no tiene ítems marcados como No.");

  const { data, error } = await supabase
    .from("servicios")
    .insert({
      cliente_id: insp.cliente_id,
      sede_id: insp.sede_id,
      inspeccion_id: insp.id,
      solicitud_id: insp.solicitud_id,
      condicion: "independiente",
    })
    .select("id")
    .single();
  if (error) fallo("crearServicioDesdeInspeccion", error);

  revalidatePath(ruta);
  revalidatePath("/servicios");
  redirect(`/servicios/${data.id}`);
}
