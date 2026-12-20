"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { fallo, idDe, rechazar, requireRol, requireSesion } from "@/lib/auth";
import { ESTADOS_MANUALES } from "@/lib/solicitudes";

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

/** El estado de la solicitud es manual: lo cambian admin y supervisor; ningún otro proceso lo modifica. */
export async function cambiarEstadoSolicitud(formData: FormData) {
  const { supabase } = await requireRol("admin", "supervisor");
  const solicitudId = idDe(formData, "solicitud_id");
  const ruta = `/solicitudes/${solicitudId}`;
  const nuevo = String(formData.get("estado") ?? "");
  if (!(ESTADOS_MANUALES as readonly string[]).includes(nuevo)) rechazar(ruta, "Estado no válido.");

  const { data: s } = await supabase.from("solicitudes").select("id").eq("id", solicitudId).single();
  if (!s) rechazar("/solicitudes", "Solicitud no encontrada.");

  const { error } = await supabase.from("solicitudes").update({ estado: nuevo }).eq("id", solicitudId);
  if (error) fallo("cambiarEstadoSolicitud", error);

  revalidatePath(ruta);
  revalidatePath("/solicitudes");
}
