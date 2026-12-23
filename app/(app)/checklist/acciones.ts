"use server";

import { revalidatePath } from "next/cache";
import { EMPLEADOS, fallo, idDe, rechazar, requireRol } from "@/lib/auth";
import { payloadInspeccion, validarInspeccion, type ErrorInspeccion } from "@/lib/checklist";
import { idOpcional, validarVinculo } from "@/lib/vinculos";

type Resultado = { ok: true; id: number } | { ok: false; mensaje: string; errores?: ErrorInspeccion[] };

/** Crea o actualiza una inspección (borrador o finalizada) en una sola transacción. */
export async function guardarInspeccion(
  id: number | null,
  datos: unknown,
  finalizar: boolean,
  solicitudId: number | null = null,
): Promise<Resultado> {
  const { supabase } = await requireRol(...EMPLEADOS);

  if (id !== null && !(Number.isInteger(id) && id > 0)) return { ok: false, mensaje: "Datos inválidos" };

  const v = validarInspeccion(datos, finalizar);
  if (!v.ok) return { ok: false, mensaje: "Revisa el formulario.", errores: v.errores };
  const d = v.datos;

  const { data: lider } = await supabase
    .from("perfiles")
    .select("id")
    .eq("id", d.team_leader_id!)
    .neq("rol", "cliente")
    .maybeSingle();
  if (!lider) return { ok: false, mensaje: "El Team Líder no es válido." };

  const idsArea = [...new Set(d.areas.map((a) => a.area_id).filter((x): x is number => x !== null))];
  if (idsArea.length) {
    const { data: validas } = await supabase.from("areas").select("id, tipo_area_id").eq("sede_id", d.sede_ids[0]).in("id", idsArea);
    const tipoDe = new Map((validas ?? []).map((a) => [a.id as number, a.tipo_area_id as number]));
    const mal = d.areas.some((a) => a.area_id !== null && tipoDe.get(a.area_id) !== a.tipo_area_id);
    if (mal) return { ok: false, mensaje: "Un área elegida no pertenece a la sede o no coincide con el tipo de la sección." };
  }

  const payload = payloadInspeccion(d);

  const { data, error } = await supabase.rpc("guardar_inspeccion", {
    p_id: id,
    p_datos: payload,
    p_finalizar: finalizar,
  });
  if (error || typeof data !== "number") {
    console.error("[checklist/guardar]", error?.message);
    return { ok: false, mensaje: "No se pudo guardar la inspección. Inténtalo de nuevo." };
  }

  // Check list creado desde una solicitud: se asocia si la solicitud es del mismo cliente.
  if (id === null && solicitudId && Number.isInteger(solicitudId) && solicitudId > 0) {
    const { data: insp } = await supabase.from("inspecciones").select("cliente_id").eq("id", data).maybeSingle();
    const valida = insp ? await validarVinculo(supabase, "solicitudes", solicitudId, insp.cliente_id) : null;
    if (valida) await supabase.from("inspecciones").update({ solicitud_id: valida }).eq("id", data);
  }

  revalidatePath("/checklist");
  revalidatePath(`/checklist/${data}`);
  return { ok: true, id: data };
}

/** Asocia (o quita) la solicitud de una inspección, también si ya está finalizada. Solo admin y supervisor. */
export async function asociarSolicitudInspeccion(formData: FormData) {
  const { supabase } = await requireRol("admin", "supervisor");
  const inspeccionId = idDe(formData, "inspeccion_id");
  const ruta = `/checklist/${inspeccionId}`;

  const { data: insp } = await supabase.from("inspecciones").select("id, cliente_id").eq("id", inspeccionId).maybeSingle();
  if (!insp) rechazar("/checklist", "Check list no encontrado.");

  const pedida = idOpcional(formData, "solicitud_id");
  const solicitudId = await validarVinculo(supabase, "solicitudes", pedida, insp.cliente_id);
  if (pedida && !solicitudId) rechazar(ruta, "La solicitud no existe o es de otro cliente.");

  const { error } = await supabase.from("inspecciones").update({ solicitud_id: solicitudId }).eq("id", inspeccionId);
  if (error) fallo("asociarSolicitudInspeccion", error);

  revalidatePath(ruta);
  revalidatePath("/checklist");
  if (solicitudId) revalidatePath(`/solicitudes/${solicitudId}`);
}
