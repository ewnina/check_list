"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { fallo, rechazar, requireSesion } from "@/lib/auth";

export async function actualizarPerfil(formData: FormData) {
  const { supabase, user } = await requireSesion();

  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) rechazar("/perfil", "El nombre es obligatorio.");
  if (nombre.length > 80) rechazar("/perfil", "El nombre es demasiado largo (máximo 80 caracteres).");

  const telefono = String(formData.get("telefono") ?? "").trim();
  if (telefono.length > 30 || !/^[0-9+()\s.-]*$/.test(telefono)) {
    rechazar("/perfil", "El teléfono solo puede llevar números, espacios y los signos + ( ) - .");
  }

  // Solo se tocan nombre y teléfono: el rol y la empresa no se pueden cambiar desde aquí.
  const { error } = await supabase
    .from("perfiles")
    .update({ nombre, telefono: telefono || null })
    .eq("id", user.id);
  if (error) fallo("actualizarPerfil", error);

  revalidatePath("/", "layout");
  redirect("/perfil?guardado=1");
}
