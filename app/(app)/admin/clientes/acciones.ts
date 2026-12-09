"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { fallo, idDe, requireRol } from "@/lib/auth";
import { TIPOS_FACTURA } from "@/lib/ncf";

function texto(formData: FormData, campo: string) {
  return String(formData.get(campo) ?? "").trim() || null;
}

function obligatorio(formData: FormData, campo: string, etiqueta: string) {
  const valor = texto(formData, campo);
  if (!valor) throw new Error(`${etiqueta} es obligatorio`);
  return valor;
}

function datosCliente(formData: FormData) {
  const rnc = texto(formData, "rnc")?.replace(/\D/g, "") ?? null;
  if (rnc && rnc.length !== 9 && rnc.length !== 11) {
    throw new Error("El RNC debe tener 9 u 11 dígitos");
  }
  const email = texto(formData, "email");
  if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new Error("Correo electrónico inválido");

  const tipoNcf = String(formData.get("tipo_ncf") ?? "B01");
  if (!(TIPOS_FACTURA as readonly string[]).includes(tipoNcf)) throw new Error("Tipo de comprobante inválido");

  return {
    requiere_ncf: formData.get("requiere_ncf") === "on",
    tipo_ncf: tipoNcf,
    nombre: obligatorio(formData, "nombre", "El nombre"),
    rnc,
    contacto: texto(formData, "contacto"),
    telefono: texto(formData, "telefono"),
    email,
    direccion: texto(formData, "direccion"),
  };
}

function ubicacionDe(formData: FormData) {
  const ubicacion = String(formData.get("ubicacion") ?? "interior");
  if (ubicacion !== "interior" && ubicacion !== "exterior") throw new Error("Ubicación inválida");
  return ubicacion;
}

function falloEliminar(contexto: string, error: { code?: string; message: string }): never {
  if (error.code === "23503") {
    console.error(`[${contexto}]`, error.message);
    throw new Error("No se puede eliminar: tiene registros asociados (solicitudes, evaluaciones, etc.)");
  }
  return fallo(contexto, error);
}

// ---------- Clientes ----------
export async function crearCliente(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const { data, error } = await supabase
    .from("clientes")
    .insert(datosCliente(formData))
    .select("id")
    .single();
  if (error) fallo("crearCliente", error);

  revalidatePath("/admin/clientes");
  redirect(`/admin/clientes/${data.id}`);
}

export async function actualizarCliente(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const id = idDe(formData, "cliente_id");
  const { error } = await supabase.from("clientes").update(datosCliente(formData)).eq("id", id);
  if (error) fallo("actualizarCliente", error);

  revalidatePath("/admin/clientes");
  revalidatePath(`/admin/clientes/${id}`);
}

// ---------- Sedes ----------
export async function crearSede(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const clienteId = idDe(formData, "cliente_id");
  const { error } = await supabase.from("sedes").insert({
    cliente_id: clienteId,
    nombre: obligatorio(formData, "nombre", "El nombre de la sede"),
    direccion: texto(formData, "direccion"),
  });
  if (error) fallo("crearSede", error);
  revalidatePath(`/admin/clientes/${clienteId}`);
}

export async function actualizarSede(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const clienteId = idDe(formData, "cliente_id");
  const { error } = await supabase
    .from("sedes")
    .update({
      nombre: obligatorio(formData, "nombre", "El nombre de la sede"),
      direccion: texto(formData, "direccion"),
    })
    .eq("id", idDe(formData, "sede_id"))
    .eq("cliente_id", clienteId);
  if (error) fallo("actualizarSede", error);
  revalidatePath(`/admin/clientes/${clienteId}`);
}

export async function eliminarSede(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const clienteId = idDe(formData, "cliente_id");
  const { error } = await supabase
    .from("sedes")
    .delete()
    .eq("id", idDe(formData, "sede_id"))
    .eq("cliente_id", clienteId);
  if (error) falloEliminar("eliminarSede", error);
  revalidatePath(`/admin/clientes/${clienteId}`);
}

// ---------- Áreas ----------
export async function crearArea(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const clienteId = idDe(formData, "cliente_id");
  const sedeId = idDe(formData, "sede_id");

  const { data: sede } = await supabase
    .from("sedes")
    .select("id")
    .eq("id", sedeId)
    .eq("cliente_id", clienteId)
    .single();
  if (!sede) throw new Error("Sede no encontrada");

  const { error } = await supabase.from("areas").insert({
    sede_id: sedeId,
    tipo_area_id: idDe(formData, "tipo_area_id"),
    nombre: obligatorio(formData, "nombre", "El nombre del área"),
    ubicacion: ubicacionDe(formData),
  });
  if (error) fallo("crearArea", error);
  revalidatePath(`/admin/clientes/${clienteId}`);
}

export async function eliminarArea(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const clienteId = idDe(formData, "cliente_id");
  const { error } = await supabase.from("areas").delete().eq("id", idDe(formData, "area_id"));
  if (error) falloEliminar("eliminarArea", error);
  revalidatePath(`/admin/clientes/${clienteId}`);
}

export async function actualizarUbicacionArea(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const clienteId = idDe(formData, "cliente_id");
  const { error } = await supabase
    .from("areas")
    .update({ ubicacion: ubicacionDe(formData) })
    .eq("id", idDe(formData, "area_id"));
  if (error) fallo("actualizarUbicacionArea", error);
  revalidatePath(`/admin/clientes/${clienteId}`);
}
