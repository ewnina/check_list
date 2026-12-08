"use server";

import { revalidatePath } from "next/cache";
import { fallo, idDe, rechazar, requireRol } from "@/lib/auth";

const RUTA = "/admin/plagas";

function datos(formData: FormData) {
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) rechazar(RUTA, "El nombre de la plaga es obligatorio.");
  if (nombre.length > 60) rechazar(RUTA, "El nombre es demasiado largo (máximo 60 caracteres).");
  return { nombre, descripcion: String(formData.get("descripcion") ?? "").trim() || null };
}

function manejar(contexto: string, error: { code?: string; message: string }): never {
  if (error.code === "23505") rechazar(RUTA, "Ya existe una plaga con ese nombre.");
  return fallo(contexto, error);
}

export async function crearPlaga(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const { error } = await supabase.from("plagas").insert(datos(formData));
  if (error) manejar("crearPlaga", error);
  revalidatePath(RUTA);
}

export async function actualizarPlaga(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const { error } = await supabase.from("plagas").update(datos(formData)).eq("id", idDe(formData, "plaga_id"));
  if (error) manejar("actualizarPlaga", error);
  revalidatePath(RUTA);
}

export async function cambiarEstadoPlaga(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const { error } = await supabase
    .from("plagas")
    .update({ activa: formData.get("activa") === "1" })
    .eq("id", idDe(formData, "plaga_id"));
  if (error) manejar("cambiarEstadoPlaga", error);
  revalidatePath(RUTA);
}
