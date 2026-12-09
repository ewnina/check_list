"use server";

import { revalidatePath } from "next/cache";
import { fallo, idDe, rechazar, requireRol } from "@/lib/auth";
import { METODOS } from "@/lib/productos";

const RUTA = "/admin/productos";

function texto(formData: FormData, campo: string, max: number) {
  const valor = String(formData.get(campo) ?? "").trim();
  if (valor.length > max) rechazar(RUTA, `El campo ${campo.replace(/_/g, " ")} es demasiado largo (máximo ${max} caracteres).`);
  return valor || null;
}

function datos(formData: FormData) {
  const nombre = texto(formData, "nombre", 80);
  if (!nombre) rechazar(RUTA, "El nombre del producto es obligatorio.");
  const metodo = texto(formData, "metodo", 20);
  if (metodo && !(METODOS as readonly string[]).includes(metodo)) rechazar(RUTA, "Método de aplicación inválido.");
  return {
    nombre,
    ingrediente_activo: texto(formData, "ingrediente_activo", 120),
    dosis_sugerida: texto(formData, "dosis_sugerida", 60),
    antidoto: texto(formData, "antidoto", 120),
    metodo,
    registro_sanitario: texto(formData, "registro_sanitario", 60),
  };
}

function manejar(contexto: string, error: { code?: string; message: string }): never {
  if (error.code === "23505") rechazar(RUTA, "Ya existe un producto con ese nombre.");
  return fallo(contexto, error);
}

export async function crearProducto(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const { error } = await supabase.from("productos").insert(datos(formData));
  if (error) manejar("crearProducto", error);
  revalidatePath(RUTA);
}

export async function actualizarProducto(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const { error } = await supabase.from("productos").update(datos(formData)).eq("id", idDe(formData, "producto_id"));
  if (error) manejar("actualizarProducto", error);
  revalidatePath(RUTA);
}

export async function cambiarEstadoProducto(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const { error } = await supabase
    .from("productos")
    .update({ activo: formData.get("activo") === "1" })
    .eq("id", idDe(formData, "producto_id"));
  if (error) manejar("cambiarEstadoProducto", error);
  revalidatePath(RUTA);
}
