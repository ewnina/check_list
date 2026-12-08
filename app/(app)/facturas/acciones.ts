"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { fallo, idDe, rechazar, requireRol } from "@/lib/auth";
import { TIPOS_CON_RNC, TIPOS_FACTURA } from "@/lib/ncf";

type Supabase = Awaited<ReturnType<typeof requireRol>>["supabase"];

function numero(valor: FormDataEntryValue | number | null, minimo = 0) {
  const n = Number(String(valor ?? "").replace(",", "."));
  if (!Number.isFinite(n) || n < minimo) throw new Error("Cantidad o precio inválido");
  return n;
}

async function recalcularSubtotal(supabase: Supabase, facturaId: number) {
  const { data, error } = await supabase
    .from("factura_lineas")
    .select("importe")
    .eq("factura_id", facturaId);
  if (error) fallo("recalcularSubtotal", error);
  const subtotal = (data ?? []).reduce((suma, l) => suma + Number(l.importe), 0);
  const { error: e2 } = await supabase
    .from("facturas")
    .update({ subtotal: Math.round(subtotal * 100) / 100 })
    .eq("id", facturaId);
  if (e2) fallo("recalcularSubtotal/update", e2);
}

export async function generarFactura(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const solicitudId = idDe(formData, "solicitud_id");

  const { data: solicitud, error: eSolicitud } = await supabase
    .from("solicitudes")
    .select("estado, clientes(requiere_ncf, tipo_ncf)")
    .eq("id", solicitudId)
    .single();
  if (eSolicitud) fallo("generarFactura/solicitud", eSolicitud);
  if (solicitud.estado !== "evaluada") {
    rechazar(`/solicitudes/${solicitudId}`, "La solicitud no está lista para facturar: debe estar en estado Evaluada.");
  }
  const cliente: any = solicitud.clientes;

  const { data: existentes } = await supabase
    .from("facturas")
    .select("id")
    .eq("solicitud_id", solicitudId)
    .neq("estado", "anulada");
  if (existentes?.length) redirect(`/facturas/${existentes[0].id}`);

  const { data: ev } = await supabase
    .from("evaluaciones")
    .select("id")
    .eq("solicitud_id", solicitudId)
    .eq("completada", true)
    .order("id", { ascending: false })
    .limit(1)
    .single();
  if (!ev) throw new Error("La solicitud no tiene una evaluación completada");

  const { data: respuestas } = await supabase
    .from("evaluacion_respuestas")
    .select("area_id, areas(nombre)")
    .eq("evaluacion_id", ev.id);

  const areas = new Map<number, string>();
  for (const r of (respuestas ?? []) as any[]) areas.set(r.area_id, r.areas?.nombre ?? `Área ${r.area_id}`);

  const { data: factura, error } = await supabase
    .from("facturas")
    .insert({ solicitud_id: solicitudId, ncf_tipo: cliente?.requiere_ncf ? cliente.tipo_ncf : null })
    .select("id")
    .single();
  if (error) fallo("generarFactura", error);

  if (areas.size) {
    const { error: e2 } = await supabase.from("factura_lineas").insert(
      [...areas].map(([area_id, nombre]) => ({
        factura_id: factura.id,
        area_id,
        descripcion: `Servicio de control de plagas – ${nombre}`,
        cantidad: 1,
        precio_unitario: 0,
      })),
    );
    if (e2) fallo("generarFactura/lineas", e2);
  }

  revalidatePath(`/solicitudes/${solicitudId}`);
  redirect(`/facturas/${factura.id}`);
}

// Campos de línea: d_<id> (descripción), c_<id> (cantidad), p_<id> (precio). Botón "eliminar" lleva el id.
export async function guardarFactura(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const facturaId = idDe(formData, "factura_id");

  const { data: factura } = await supabase
    .from("facturas")
    .select("estado")
    .eq("id", facturaId)
    .single();
  if (factura?.estado !== "borrador") throw new Error("Solo se puede editar una factura en borrador");

  const eliminar = Number(formData.get("eliminar") ?? 0);

  for (const [clave, valor] of formData.entries()) {
    if (!clave.startsWith("d_")) continue;
    const lineaId = Number(clave.slice(2));
    if (!Number.isInteger(lineaId) || lineaId === eliminar) continue;
    const descripcion = String(valor).trim();
    if (!descripcion) throw new Error("La descripción de una línea no puede estar vacía");
    const { error } = await supabase
      .from("factura_lineas")
      .update({
        descripcion,
        cantidad: numero(formData.get(`c_${lineaId}`)),
        precio_unitario: numero(formData.get(`p_${lineaId}`)),
      })
      .eq("id", lineaId)
      .eq("factura_id", facturaId);
    if (error) fallo("guardarFactura/linea", error);
  }

  if (eliminar) {
    const { error } = await supabase
      .from("factura_lineas")
      .delete()
      .eq("id", eliminar)
      .eq("factura_id", facturaId);
    if (error) fallo("guardarFactura/eliminar", error);
  }

  const nueva = String(formData.get("nueva_descripcion") ?? "").trim();
  if (nueva) {
    const { error } = await supabase.from("factura_lineas").insert({
      factura_id: facturaId,
      descripcion: nueva,
      cantidad: numero(formData.get("nueva_cantidad") || 1),
      precio_unitario: numero(formData.get("nuevo_precio") || 0),
    });
    if (error) fallo("guardarFactura/nueva", error);
  }

  const fecha = String(formData.get("fecha") ?? "");
  if (fecha) {
    const { error } = await supabase.from("facturas").update({ fecha }).eq("id", facturaId);
    if (error) fallo("guardarFactura/fecha", error);
  }

  if (formData.has("ncf_tipo")) {
    const tipo = String(formData.get("ncf_tipo") ?? "");
    if (tipo && !(TIPOS_FACTURA as readonly string[]).includes(tipo)) throw new Error("Tipo de comprobante inválido");
    const { error } = await supabase.from("facturas").update({ ncf_tipo: tipo || null }).eq("id", facturaId);
    if (error) fallo("guardarFactura/ncf_tipo", error);
  }

  await recalcularSubtotal(supabase, facturaId);
  revalidatePath(`/facturas/${facturaId}`);
}

export async function cambiarEstadoFactura(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const facturaId = idDe(formData, "factura_id");
  const nuevo = String(formData.get("estado"));

  const { data: f } = await supabase
    .from("facturas")
    .select("estado, subtotal, solicitud_id, ncf_tipo, solicitudes(clientes(rnc))")
    .eq("id", facturaId)
    .single();
  if (!f) throw new Error("Factura no encontrada");

  const permitidas: Record<string, string[]> = {
    borrador: ["emitida", "anulada"],
    emitida: ["pagada", "anulada"],
  };
  if (!permitidas[f.estado]?.includes(nuevo)) rechazar(`/facturas/${facturaId}`, "Cambio de estado no permitido");
  if (nuevo === "emitida" && Number(f.subtotal) <= 0) {
    rechazar(`/facturas/${facturaId}`, "La factura debe tener un subtotal mayor a cero para emitirse: asigna precios y pulsa Guardar cambios.");
  }

  if (nuevo === "emitida" && f.ncf_tipo) {
    const rnc = (f.solicitudes as any)?.clientes?.rnc;
    if (TIPOS_CON_RNC.includes(f.ncf_tipo) && !rnc) {
      rechazar(`/facturas/${facturaId}`, "El comprobante elegido exige que el cliente tenga RNC: regístralo en Clientes y sedes.");
    }
    const { error: eNcf } = await supabase.rpc("asignar_ncf", { p_factura: facturaId });
    if (eNcf) {
      if (eNcf.code === "P0001") rechazar(`/facturas/${facturaId}`, eNcf.message);
      fallo("cambiarEstadoFactura/ncf", eNcf);
    }
  }

  const { error } = await supabase.from("facturas").update({ estado: nuevo }).eq("id", facturaId);
  if (error) fallo("cambiarEstadoFactura", error);

  if (nuevo === "emitida") {
    const { error: e2 } = await supabase
      .from("solicitudes")
      .update({ estado: "facturada" })
      .eq("id", f.solicitud_id);
    if (e2) fallo("cambiarEstadoFactura/solicitud", e2);
  } else if (nuevo === "anulada") {
    const { error: e2 } = await supabase
      .from("solicitudes")
      .update({ estado: "evaluada" })
      .eq("id", f.solicitud_id)
      .eq("estado", "facturada");
    if (e2) fallo("cambiarEstadoFactura/solicitud", e2);
  }

  revalidatePath(`/facturas/${facturaId}`);
  revalidatePath(`/solicitudes/${f.solicitud_id}`);
  revalidatePath("/solicitudes");
}
