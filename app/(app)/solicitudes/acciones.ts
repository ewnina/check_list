"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { EMPLEADOS, fallo, idDe, rechazar, requireRol, requireSesion } from "@/lib/auth";

// ---------- 1. Solicitud ----------
export async function crearSolicitud(formData: FormData) {
  const { supabase, perfil } = await requireSesion();
  const sedeId = idDe(formData, "sede_id");

  const { data: sede } = await supabase
    .from("sedes")
    .select("id, cliente_id")
    .eq("id", sedeId)
    .single();
  if (!sede) throw new Error("Sede no encontrada");
  if (perfil.rol === "cliente" && sede.cliente_id !== perfil.cliente_id) {
    throw new Error("Sede no encontrada");
  }

  const descripcion = String(formData.get("descripcion") ?? "").trim();
  if (!descripcion) throw new Error("La descripción es obligatoria");

  const { data: catalogo } = await supabase.from("plagas").select("nombre").eq("activa", true);
  const permitidas = new Set((catalogo ?? []).map((p: any) => p.nombre));
  const marcadas = formData.getAll("plagas_cat").map(String).filter((n) => permitidas.has(n));
  const otras = String(formData.get("plagas_otras") ?? "").trim().slice(0, 120);
  const plagas = [...marcadas, ...(otras ? [otras] : [])].join(", ") || null;

  const { data, error } = await supabase
    .from("solicitudes")
    .insert({
      cliente_id: sede.cliente_id,
      sede_id: sede.id,
      descripcion,
      plagas,
      frecuencia: String(formData.get("frecuencia") ?? "") || null,
      fecha_preferida: String(formData.get("fecha_preferida") ?? "") || null,
    })
    .select("id")
    .single();
  if (error) fallo("crearSolicitud", error);

  revalidatePath("/solicitudes");
  redirect(`/solicitudes/${data.id}`);
}

// ---------- 2. Evaluación ----------
export async function iniciarEvaluacion(formData: FormData) {
  const { supabase, user } = await requireRol(...EMPLEADOS);
  const solicitudId = idDe(formData, "solicitud_id");

  const { data: existente } = await supabase
    .from("evaluaciones")
    .select("id")
    .eq("solicitud_id", solicitudId)
    .limit(1)
    .maybeSingle();
  if (existente) redirect(`/evaluaciones/${existente.id}`);

  const { data, error } = await supabase
    .from("evaluaciones")
    .insert({ solicitud_id: solicitudId, team_lider_id: user.id })
    .select("id")
    .single();
  if (error) fallo("iniciarEvaluacion", error);

  const { error: e2 } = await supabase
    .from("solicitudes")
    .update({ estado: "en_evaluacion" })
    .eq("id", solicitudId);
  if (e2) fallo("iniciarEvaluacion/estado", e2);

  revalidatePath(`/solicitudes/${solicitudId}`);
  redirect(`/evaluaciones/${data.id}`);
}

export async function agregarArea(formData: FormData) {
  const { supabase } = await requireRol(...EMPLEADOS);
  const evaluacionId = idDe(formData, "evaluacion_id");
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) throw new Error("El nombre del área es obligatorio");

  const { error } = await supabase.from("areas").insert({
    sede_id: idDe(formData, "sede_id"),
    tipo_area_id: idDe(formData, "tipo_area_id"),
    nombre,
  });
  if (error) fallo("agregarArea", error);
  revalidatePath(`/evaluaciones/${evaluacionId}`);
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

  const { data: ev } = await supabase
    .from("evaluaciones")
    .select("completada, solicitudes(sede_id)")
    .eq("id", evaluacionId)
    .single();
  if (!ev) rechazar("/evaluaciones", "Evaluación no encontrada.");
  if (ev.completada) rechazar(ruta, "La evaluación ya fue finalizada: no se pueden eliminar áreas.");

  await guardarAvance(supabase, formData, evaluacionId);

  const { data: area } = await supabase.from("areas").select("id, sede_id, nombre").eq("id", areaId).single();
  if (!area || area.sede_id !== (ev.solicitudes as any)?.sede_id) rechazar(ruta, "Área no encontrada.");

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

  const { data: ev } = await supabase
    .from("evaluaciones")
    .select("solicitud_id, completada")
    .eq("id", evaluacionId)
    .single();
  if (!ev) throw new Error("Evaluación no encontrada");
  if (ev.completada) throw new Error("La evaluación ya fue finalizada");
  const solicitudId = ev.solicitud_id;

  await guardarAvance(supabase, formData, evaluacionId, finalizar);

  if (finalizar) {
    const { data: sol } = await supabase.from("solicitudes").select("contrato_id").eq("id", solicitudId).single();
    const { error: e2 } = await supabase
      .from("solicitudes")
      .update({ estado: sol?.contrato_id ? "completada" : "evaluada" })
      .eq("id", solicitudId);
    if (e2) fallo("guardarEvaluacion/estado", e2);
    revalidatePath(`/solicitudes/${solicitudId}`);
    redirect(`/solicitudes/${solicitudId}`);
  }
  revalidatePath(`/evaluaciones/${evaluacionId}`);
}
