"use server";

import { revalidatePath } from "next/cache";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { payloadInspeccion, validarInspeccion, type ErrorInspeccion } from "@/lib/checklist";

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

  revalidatePath("/checklist");
  revalidatePath(`/checklist/${data}`);
  return { ok: true, id: data };
}
