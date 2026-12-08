"use server";

import { revalidatePath } from "next/cache";
import { fallo, requireRol, type Rol } from "@/lib/auth";

const ROLES: Rol[] = ["admin", "supervisor", "tecnico", "cliente"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function actualizarUsuario(formData: FormData) {
  const { supabase, user } = await requireRol("admin");

  const id = String(formData.get("perfil_id") ?? "");
  if (!UUID.test(id)) throw new Error("Datos inválidos");

  const rol = String(formData.get("rol") ?? "") as Rol;
  if (!ROLES.includes(rol)) throw new Error("Rol inválido");

  if (id === user.id && rol !== "admin") {
    throw new Error("No puedes quitarte a ti mismo el rol de administrador");
  }

  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) throw new Error("El nombre es obligatorio");

  let clienteId: number | null = null;
  if (rol === "cliente") {
    clienteId = Number(formData.get("cliente_id"));
    if (!Number.isInteger(clienteId) || clienteId <= 0) {
      throw new Error("Un usuario con rol cliente debe tener una empresa asignada");
    }
    const { data: cliente } = await supabase
      .from("clientes")
      .select("id")
      .eq("id", clienteId)
      .single();
    if (!cliente) throw new Error("Empresa no encontrada");
  }

  const { error } = await supabase
    .from("perfiles")
    .update({
      nombre,
      rol,
      cliente_id: clienteId,
      telefono: String(formData.get("telefono") ?? "").trim() || null,
    })
    .eq("id", id);
  if (error) fallo("actualizarUsuario", error);

  revalidatePath("/admin/usuarios");
}
