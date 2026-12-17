"use server";

import { revalidatePath } from "next/cache";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { validarInspeccion, type ErrorInspeccion } from "@/lib/checklist";

type Resultado = { ok: true; id: number } | { ok: false; mensaje: string; errores?: ErrorInspeccion[] };

/** Crea o actualiza una inspección (borrador o finalizada) en una sola transacción. */
export async function guardarInspeccion(id: number | null, datos: unknown, finalizar: boolean): Promise<Resultado> {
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

  const payload = {
    sede_id: d.sede_id,
    team_leader_id: d.team_leader_id,
    nombre_realizo: d.realizo.nombre,
    firma_realizo_url: d.realizo.ruta,
    nombre_recibio: d.recibio.nombre,
    firma_recibio_url: d.recibio.ruta,
    areas: d.areas.map((a) => ({
      tipo_area_id: a.tipo_area_id,
      area_nombre: a.area_nombre,
      no_aplica: a.no_aplica,
      items: a.items.map((i) => ({
        item_id: i.item_id,
        item: i.item,
        resultado: a.no_aplica ? null : i.resultado,
        observaciones: a.no_aplica ? "" : i.observaciones,
        fotos: a.no_aplica ? [] : i.fotos,
      })),
    })),
  };

  const { data, error } = await supabase.rpc("guardar_inspeccion", {
    p_id: id,
    p_datos: payload,
    p_finalizar: finalizar,
  });
  if (error || typeof data !== "number") {
    console.error("[checklist/guardar]", error?.message);
    return { ok: false, mensaje: "No se pudo guardar la inspección. Inténtalo de nuevo." };
  }

  revalidatePath("/checklist");
  revalidatePath(`/checklist/${data}`);
  return { ok: true, id: data };
}
