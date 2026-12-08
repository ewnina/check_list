"use server";

import { revalidatePath } from "next/cache";
import { fallo, idDe, requireRol } from "@/lib/auth";

function obligatorio(formData: FormData, campo: string, etiqueta: string) {
  const valor = String(formData.get(campo) ?? "").trim();
  if (!valor) throw new Error(`${etiqueta} es obligatorio`);
  return valor;
}

function manejar(contexto: string, error: { code?: string; message: string }): never {
  console.error(`[${contexto}]`, error.message);
  if (error.code === "23505") throw new Error("Ya existe un tipo de área con ese nombre");
  if (error.code === "23503") {
    throw new Error("No se puede eliminar: está en uso (áreas o evaluaciones registradas)");
  }
  return fallo(contexto, error);
}

// ---------- Tipos de área ----------
export async function crearTipoArea(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const { error } = await supabase
    .from("tipos_area")
    .insert({ nombre: obligatorio(formData, "nombre", "El nombre") });
  if (error) manejar("crearTipoArea", error);
  revalidatePath("/admin/checklist");
}

export async function renombrarTipoArea(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const { error } = await supabase
    .from("tipos_area")
    .update({ nombre: obligatorio(formData, "nombre", "El nombre") })
    .eq("id", idDe(formData, "tipo_area_id"));
  if (error) manejar("renombrarTipoArea", error);
  revalidatePath("/admin/checklist");
}

export async function eliminarTipoArea(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const { error } = await supabase.from("tipos_area").delete().eq("id", idDe(formData, "tipo_area_id"));
  if (error) manejar("eliminarTipoArea", error);
  revalidatePath("/admin/checklist");
}

// ---------- Ítems del checklist ----------
export async function crearItem(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const tipoId = idDe(formData, "tipo_area_id");

  const { data: ultimo } = await supabase
    .from("checklist_items")
    .select("orden")
    .eq("tipo_area_id", tipoId)
    .order("orden", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("checklist_items").insert({
    tipo_area_id: tipoId,
    descripcion: obligatorio(formData, "descripcion", "La descripción"),
    orden: (ultimo?.orden ?? 0) + 1,
  });
  if (error) manejar("crearItem", error);
  revalidatePath("/admin/checklist");
}

export async function actualizarItem(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const orden = Number(formData.get("orden"));
  if (!Number.isInteger(orden) || orden < 0) throw new Error("Orden inválido");

  const { error } = await supabase
    .from("checklist_items")
    .update({ descripcion: obligatorio(formData, "descripcion", "La descripción"), orden })
    .eq("id", idDe(formData, "item_id"));
  if (error) manejar("actualizarItem", error);
  revalidatePath("/admin/checklist");
}

export async function eliminarItem(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const { error } = await supabase.from("checklist_items").delete().eq("id", idDe(formData, "item_id"));
  if (error) manejar("eliminarItem", error);
  revalidatePath("/admin/checklist");
}
