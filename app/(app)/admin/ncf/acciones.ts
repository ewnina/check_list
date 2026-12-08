"use server";

import { revalidatePath } from "next/cache";
import { fallo, idDe, rechazar, requireRol } from "@/lib/auth";
import { TIPOS_NCF } from "@/lib/ncf";

const RUTA = "/admin/ncf";

export async function crearSecuencia(formData: FormData) {
  const { supabase } = await requireRol("admin");

  const tipo = String(formData.get("tipo") ?? "");
  const desde = Number(formData.get("desde"));
  const hasta = Number(formData.get("hasta"));
  const vence = String(formData.get("vence") ?? "");

  if (!(tipo in TIPOS_NCF)) rechazar(RUTA, "Tipo de comprobante inválido.");
  if (!Number.isInteger(desde) || !Number.isInteger(hasta) || desde < 1 || hasta > 99_999_999) {
    rechazar(RUTA, "El rango debe estar formado por números enteros entre 1 y 99,999,999.");
  }
  if (hasta < desde) rechazar(RUTA, "El número final no puede ser menor que el inicial.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vence)) rechazar(RUTA, "Indica la fecha de vencimiento.");

  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
  if (vence < hoy) rechazar(RUTA, "La fecha de vencimiento ya pasó.");

  const { data: solapadas, error: eSolape } = await supabase
    .from("ncf_secuencias")
    .select("id")
    .eq("tipo", tipo)
    .lte("desde", hasta)
    .gte("hasta", desde)
    .limit(1);
  if (eSolape) fallo("crearSecuencia/solape", eSolape);
  if (solapadas?.length) rechazar(RUTA, `El rango se solapa con otra secuencia ${tipo} ya registrada.`);

  const { error } = await supabase.from("ncf_secuencias").insert({ tipo, desde, hasta, siguiente: desde, vence });
  if (error) fallo("crearSecuencia", error);
  revalidatePath(RUTA);
}

export async function cambiarEstadoSecuencia(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const { error } = await supabase
    .from("ncf_secuencias")
    .update({ activa: formData.get("activa") === "1" })
    .eq("id", idDe(formData, "secuencia_id"));
  if (error) fallo("cambiarEstadoSecuencia", error);
  revalidatePath(RUTA);
}
