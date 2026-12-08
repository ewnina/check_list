"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// ---------- 1. Solicitud ----------
export async function crearSolicitud(formData: FormData) {
  const supabase = await createClient();
  const sedeId = Number(formData.get("sede_id"));

  const { data: sede } = await supabase
    .from("sedes")
    .select("id, cliente_id")
    .eq("id", sedeId)
    .single();
  if (!sede) throw new Error("Sede no encontrada");

  const { data, error } = await supabase
    .from("solicitudes")
    .insert({
      cliente_id: sede.cliente_id,
      sede_id: sede.id,
      descripcion: String(formData.get("descripcion") ?? "").trim(),
      plagas: String(formData.get("plagas") ?? "").trim() || null,
      frecuencia: String(formData.get("frecuencia") ?? "") || null,
      fecha_preferida: String(formData.get("fecha_preferida") ?? "") || null,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  revalidatePath("/solicitudes");
  redirect(`/solicitudes/${data.id}`);
}

// ---------- 2. Evaluación ----------
export async function iniciarEvaluacion(formData: FormData) {
  const supabase = await createClient();
  const solicitudId = Number(formData.get("solicitud_id"));
  const { data: { user } } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("evaluaciones")
    .insert({ solicitud_id: solicitudId, team_lider_id: user?.id })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  await supabase.from("solicitudes").update({ estado: "en_evaluacion" }).eq("id", solicitudId);
  redirect(`/evaluaciones/${data.id}`);
}

export async function agregarArea(formData: FormData) {
  const supabase = await createClient();
  const evaluacionId = Number(formData.get("evaluacion_id"));
  const { error } = await supabase.from("areas").insert({
    sede_id: Number(formData.get("sede_id")),
    tipo_area_id: Number(formData.get("tipo_area_id")),
    nombre: String(formData.get("nombre") ?? "").trim(),
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/evaluaciones/${evaluacionId}`);
}

export async function guardarEvaluacion(formData: FormData) {
  const supabase = await createClient();
  const evaluacionId = Number(formData.get("evaluacion_id"));
  const solicitudId = Number(formData.get("solicitud_id"));
  const finalizar = formData.get("finalizar") === "1";

  // Campos con nombre r_<area>_<item> (Ok/No/NA) y o_<area>_<item> (observación)
  const respuestas: {
    evaluacion_id: number;
    area_id: number;
    item_id: number;
    ok: boolean | null;
    observaciones: string | null;
  }[] = [];

  for (const [clave, valor] of formData.entries()) {
    if (!clave.startsWith("r_")) continue;
    const [, area, item] = clave.split("_");
    const obs = String(formData.get(`o_${area}_${item}`) ?? "").trim();
    respuestas.push({
      evaluacion_id: evaluacionId,
      area_id: Number(area),
      item_id: Number(item),
      ok: valor === "ok" ? true : valor === "no" ? false : null,
      observaciones: obs || null,
    });
  }

  if (respuestas.length) {
    const { error } = await supabase
      .from("evaluacion_respuestas")
      .upsert(respuestas, { onConflict: "evaluacion_id,area_id,item_id" });
    if (error) throw new Error(error.message);
  }

  await supabase
    .from("evaluaciones")
    .update({
      fecha: String(formData.get("fecha") ?? "") || undefined,
      hora: String(formData.get("hora") ?? "") || null,
      observaciones_generales: String(formData.get("observaciones_generales") ?? "").trim() || null,
      ...(finalizar ? { completada: true } : {}),
    })
    .eq("id", evaluacionId);

  if (finalizar) {
    await supabase.from("solicitudes").update({ estado: "evaluada" }).eq("id", solicitudId);
    revalidatePath(`/solicitudes/${solicitudId}`);
    redirect(`/solicitudes/${solicitudId}`);
  }
  revalidatePath(`/evaluaciones/${evaluacionId}`);
}
