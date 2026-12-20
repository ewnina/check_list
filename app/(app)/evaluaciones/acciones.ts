"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { EMPLEADOS, fallo, idDe, rechazar, requireRol } from "@/lib/auth";
import { idOpcional, validarVinculo } from "@/lib/vinculos";

/** Evaluación independiente: cliente y sede propios; la solicitud es un vínculo opcional del mismo cliente. */
export async function crearEvaluacion(formData: FormData) {
  const { supabase, user } = await requireRol(...EMPLEADOS);
  const ruta = "/evaluaciones/nueva";
  const sedeId = idDe(formData, "sede_id");
  const solicitudId = idOpcional(formData, "solicitud_id");

  const { data: sede } = await supabase.from("sedes").select("id, cliente_id").eq("id", sedeId).single();
  if (!sede) rechazar(ruta, "Sede no encontrada.");

  if (solicitudId && !(await validarVinculo(supabase, "solicitudes", solicitudId, sede.cliente_id))) {
    rechazar(ruta, "La solicitud elegida no pertenece al cliente de la sede.");
  }

  const { data, error } = await supabase
    .from("evaluaciones")
    .insert({ cliente_id: sede.cliente_id, sede_id: sede.id, solicitud_id: solicitudId, team_lider_id: user.id })
    .select("id")
    .single();
  if (error) fallo("crearEvaluacion", error);

  revalidatePath("/evaluaciones");
  if (solicitudId) revalidatePath(`/solicitudes/${solicitudId}`);
  redirect(`/evaluaciones/${data.id}`);
}

/** Atajo desde una solicitud: precarga cliente, sede y solicitud. No cambia el estado de la solicitud. */
export async function iniciarEvaluacion(formData: FormData) {
  const { supabase, user } = await requireRol(...EMPLEADOS);
  const solicitudId = idDe(formData, "solicitud_id");
  const ruta = `/solicitudes/${solicitudId}`;

  const { data: sol } = await supabase.from("solicitudes").select("id, cliente_id, sede_id").eq("id", solicitudId).single();
  if (!sol) rechazar("/solicitudes", "Solicitud no encontrada.");
  if (!sol.sede_id) rechazar(ruta, "La solicitud no tiene sede: no se puede iniciar la evaluación.");

  const { data: enCurso } = await supabase
    .from("evaluaciones")
    .select("id")
    .eq("solicitud_id", solicitudId)
    .eq("completada", false)
    .limit(1)
    .maybeSingle();
  if (enCurso) redirect(`/evaluaciones/${enCurso.id}`);

  const { data, error } = await supabase
    .from("evaluaciones")
    .insert({ solicitud_id: sol.id, cliente_id: sol.cliente_id, sede_id: sol.sede_id, team_lider_id: user.id })
    .select("id")
    .single();
  if (error) fallo("iniciarEvaluacion", error);

  revalidatePath(ruta);
  revalidatePath("/evaluaciones");
  redirect(`/evaluaciones/${data.id}`);
}

/** Asocia (o quita con vacío) la solicitud de una evaluación; debe ser del mismo cliente. */
export async function asociarSolicitudEvaluacion(formData: FormData) {
  const { supabase } = await requireRol(...EMPLEADOS);
  const evaluacionId = idDe(formData, "evaluacion_id");
  const ruta = `/evaluaciones/${evaluacionId}`;

  const { data: ev } = await supabase.from("evaluaciones").select("id, cliente_id, solicitud_id").eq("id", evaluacionId).single();
  if (!ev) rechazar("/evaluaciones", "Evaluación no encontrada.");

  const pedida = idOpcional(formData, "solicitud_id");
  const solicitudId = await validarVinculo(supabase, "solicitudes", pedida, ev.cliente_id);
  if (pedida && !solicitudId) rechazar(ruta, "La solicitud elegida no pertenece al cliente de la evaluación.");

  const { error } = await supabase.from("evaluaciones").update({ solicitud_id: solicitudId }).eq("id", evaluacionId);
  if (error) fallo("asociarSolicitudEvaluacion", error);

  revalidatePath(ruta);
  revalidatePath("/evaluaciones");
  if (ev.solicitud_id) revalidatePath(`/solicitudes/${ev.solicitud_id}`);
  if (solicitudId) revalidatePath(`/solicitudes/${solicitudId}`);
}

export async function agregarArea(formData: FormData) {
  const { supabase } = await requireRol(...EMPLEADOS);
  const evaluacionId = idDe(formData, "evaluacion_id");
  const ruta = `/evaluaciones/${evaluacionId}`;
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) rechazar(ruta, "El nombre del área es obligatorio.");

  const { data: ev } = await supabase.from("evaluaciones").select("sede_id, completada").eq("id", evaluacionId).single();
  if (!ev?.sede_id) rechazar("/evaluaciones", "Evaluación no encontrada.");
  if (ev.completada) rechazar(ruta, "La evaluación ya fue finalizada: no se pueden agregar áreas.");

  const { error } = await supabase.from("areas").insert({
    sede_id: ev.sede_id,
    tipo_area_id: idDe(formData, "tipo_area_id"),
    nombre,
  });
  if (error) fallo("agregarArea", error);
  revalidatePath(ruta);
}

type Supabase = Awaited<ReturnType<typeof requireRol>>["supabase"];

// Campos con nombre r_<area>_<item> (Ok/No/NA) y o_<area>_<item> (observación)
async function guardarAvance(supabase: Supabase, formData: FormData, evaluacionId: number, finalizar = false) {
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
    if (error) fallo("guardarEvaluacion/respuestas", error);
  }

  const { error } = await supabase
    .from("evaluaciones")
    .update({
      fecha: String(formData.get("fecha") ?? "") || undefined,
      hora: String(formData.get("hora") ?? "") || null,
      observaciones_generales: String(formData.get("observaciones_generales") ?? "").trim() || null,
      ...(finalizar ? { completada: true } : {}),
    })
    .eq("id", evaluacionId);
  if (error) fallo("guardarEvaluacion", error);
}

export async function eliminarArea(formData: FormData) {
  const { supabase } = await requireRol(...EMPLEADOS);
  const evaluacionId = idDe(formData, "evaluacion_id");
  const areaId = idDe(formData, "area_id");
  const ruta = `/evaluaciones/${evaluacionId}`;

  const { data: ev } = await supabase.from("evaluaciones").select("completada, sede_id").eq("id", evaluacionId).single();
  if (!ev) rechazar("/evaluaciones", "Evaluación no encontrada.");
  if (ev.completada) rechazar(ruta, "La evaluación ya fue finalizada: no se pueden eliminar áreas.");

  await guardarAvance(supabase, formData, evaluacionId);

  const { data: area } = await supabase.from("areas").select("id, sede_id, nombre").eq("id", areaId).single();
  if (!area || area.sede_id !== ev.sede_id) rechazar(ruta, "Área no encontrada.");

  const enUso = `El área «${area.nombre}» ya se usa en otra evaluación, cotización, factura o servicio y no se puede eliminar.`;
  const [otras, cot, fac] = await Promise.all([
    supabase.from("evaluacion_respuestas").select("id", { count: "exact", head: true }).eq("area_id", areaId).neq("evaluacion_id", evaluacionId),
    supabase.from("cotizacion_lineas").select("id", { count: "exact", head: true }).eq("area_id", areaId),
    supabase.from("factura_lineas").select("id", { count: "exact", head: true }).eq("area_id", areaId),
  ]);
  if (otras.error) fallo("eliminarArea/otras", otras.error);
  if (cot.error) fallo("eliminarArea/cotizaciones", cot.error);
  if (fac.error) fallo("eliminarArea/facturas", fac.error);
  if (otras.count || cot.count || fac.count) rechazar(ruta, enUso);

  const { error: eResp } = await supabase
    .from("evaluacion_respuestas")
    .delete()
    .eq("evaluacion_id", evaluacionId)
    .eq("area_id", areaId);
  if (eResp) fallo("eliminarArea/respuestas", eResp);

  const { error } = await supabase.from("areas").delete().eq("id", areaId);
  if (error) {
    if (error.code === "23503") rechazar(ruta, enUso);
    fallo("eliminarArea", error);
  }

  revalidatePath(ruta);
}

export async function guardarEvaluacion(formData: FormData) {
  const { supabase } = await requireRol(...EMPLEADOS);
  const evaluacionId = idDe(formData, "evaluacion_id");
  const finalizar = formData.get("finalizar") === "1";
  const ruta = `/evaluaciones/${evaluacionId}`;

  const { data: ev } = await supabase.from("evaluaciones").select("solicitud_id, completada").eq("id", evaluacionId).single();
  if (!ev) rechazar("/evaluaciones", "Evaluación no encontrada.");
  if (ev.completada) rechazar(ruta, "La evaluación ya fue finalizada.");

  await guardarAvance(supabase, formData, evaluacionId, finalizar);

  revalidatePath(ruta);
  revalidatePath("/evaluaciones");
  if (ev.solicitud_id) revalidatePath(`/solicitudes/${ev.solicitud_id}`);
  if (finalizar) redirect(ruta);
}
