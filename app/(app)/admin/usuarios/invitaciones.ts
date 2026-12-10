"use server";

import { revalidatePath } from "next/cache";
import { fallo, idDe, rechazar, requireSuperusuario, type Rol } from "@/lib/auth";

const RUTA = "/admin/usuarios";
const ROLES: Rol[] = ["admin", "supervisor", "tecnico", "cliente"];
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function crearInvitacion(formData: FormData) {
  const { supabase, user } = await requireSuperusuario();

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!CORREO.test(email) || email.length > 200) rechazar(RUTA, "Escribe un correo válido.");

  const rol = String(formData.get("rol") ?? "") as Rol;
  if (!ROLES.includes(rol)) rechazar(RUTA, "Rol inválido.");

  let clienteId: number | null = null;
  if (rol === "cliente") {
    clienteId = Number(formData.get("cliente_id"));
    if (!Number.isInteger(clienteId) || clienteId <= 0) rechazar(RUTA, "Un usuario cliente necesita una empresa.");
    const { data: cliente } = await supabase.from("clientes").select("id").eq("id", clienteId).maybeSingle();
    if (!cliente) rechazar(RUTA, "Empresa no encontrada.");
  }

  const { data: existente } = await supabase.from("invitaciones").select("id, usada_at").eq("email", email).maybeSingle();
  if (existente) rechazar(RUTA, existente.usada_at ? "Ese correo ya tiene una cuenta." : "Ese correo ya tiene una invitación pendiente.");

  const { error } = await supabase.from("invitaciones").insert({
    email,
    nombre: String(formData.get("nombre") ?? "").trim().slice(0, 120) || null,
    rol,
    cliente_id: clienteId,
    creada_por: user.id,
  });
  if (error) fallo("crearInvitacion", error);

  revalidatePath(RUTA);
}

export async function eliminarInvitacion(formData: FormData) {
  const { supabase } = await requireSuperusuario();
  const id = idDe(formData, "invitacion_id");

  const { error } = await supabase.from("invitaciones").delete().eq("id", id).is("usada_at", null);
  if (error) fallo("eliminarInvitacion", error);

  revalidatePath(RUTA);
}
