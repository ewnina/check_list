"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { fallo, idDe, rechazar, requireRol } from "@/lib/auth";
import { idOpcional, validarVinculo } from "@/lib/vinculos";

type Supabase = Awaited<ReturnType<typeof requireRol>>["supabase"];

function numero(valor: FormDataEntryValue | number | null, minimo = 0) {
  const n = Number(String(valor ?? "").replace(",", "."));
  if (!Number.isFinite(n) || n < minimo) throw new Error("Cantidad o precio inválido");
  return n;
}

async function recalcularSubtotal(supabase: Supabase, cotizacionId: number) {
  const { data, error } = await supabase
    .from("cotizacion_lineas")
    .select("importe")
    .eq("cotizacion_id", cotizacionId);
  if (error) fallo("cotizacion/recalcularSubtotal", error);
  const subtotal = (data ?? []).reduce((suma, l) => suma + Number(l.importe), 0);
  const { error: e2 } = await supabase
    .from("cotizaciones")
    .update({ subtotal: Math.round(subtotal * 100) / 100 })
    .eq("id", cotizacionId);
  if (e2) fallo("cotizacion/recalcularSubtotal/update", e2);
}

// El campo `destino` llega como "<cliente_id>:<sede_id>"; la sede puede ir vacía.
function leerDestino(formData: FormData) {
  const [c, s = ""] = String(formData.get("destino") ?? "").split(":");
  const clienteId = Number(c);
  const sedeId = s ? Number(s) : null;
  if (!Number.isInteger(clienteId) || clienteId <= 0) return null;
  if (sedeId !== null && (!Number.isInteger(sedeId) || sedeId <= 0)) return null;
  return { clienteId, sedeId };
}

/** Crea una cotización independiente. Solicitud e inspección son vínculos opcionales del mismo cliente. */
export async function crearCotizacion(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const ruta = "/cotizaciones/nueva";

  const destino = leerDestino(formData);
  if (!destino) rechazar(ruta, "Elige el cliente y la sede de la cotización.");
  const { clienteId, sedeId } = destino;

  const { data: cliente } = await supabase.from("clientes").select("id").eq("id", clienteId).maybeSingle();
  if (!cliente) rechazar(ruta, "Cliente no encontrado.");
  if (sedeId) {
    const { data: sede } = await supabase.from("sedes").select("id").eq("id", sedeId).eq("cliente_id", clienteId).maybeSingle();
    if (!sede) rechazar(ruta, "La sede no pertenece al cliente.");
  }

  const solicitudCruda = idOpcional(formData, "solicitud_id");
  const inspeccionCruda = idOpcional(formData, "inspeccion_id");
  const solicitudId = await validarVinculo(supabase, "solicitudes", solicitudCruda, clienteId);
  const inspeccionId = await validarVinculo(supabase, "inspecciones", inspeccionCruda, clienteId);
  if (solicitudCruda && !solicitudId) rechazar(ruta, "La solicitud elegida no es de este cliente.");
  if (inspeccionCruda && !inspeccionId) rechazar(ruta, "La inspección elegida no es de este cliente.");

  const { data: cotizacion, error } = await supabase
    .from("cotizaciones")
    .insert({ cliente_id: clienteId, sede_id: sedeId, solicitud_id: solicitudId, inspeccion_id: inspeccionId })
    .select("id")
    .single();
  if (error) fallo("crearCotizacion", error);

  // Atajo: una línea por sección de la inspección que aplica, con precios en 0.
  if (inspeccionId && formData.get("lineas_por_area")) {
    const { data: secciones, error: eSec } = await supabase
      .from("inspeccion_areas")
      .select("area_id, area_nombre, orden")
      .eq("inspeccion_id", inspeccionId)
      .eq("no_aplica", false)
      .order("orden");
    if (eSec) fallo("crearCotizacion/secciones", eSec);

    if (secciones?.length) {
      const { error: e2 } = await supabase.from("cotizacion_lineas").insert(
        (secciones as any[]).map((a) => ({
          cotizacion_id: cotizacion.id,
          area_id: a.area_id ?? null,
          descripcion: `Servicio de control de plagas – ${a.area_nombre}`,
          cantidad: 1,
          precio_unitario: 0,
        })),
      );
      if (e2) fallo("crearCotizacion/lineas", e2);
    }
  }

  revalidatePath("/cotizaciones");
  if (solicitudId) revalidatePath(`/solicitudes/${solicitudId}`);
  redirect(`/cotizaciones/${cotizacion.id}`);
}

/** Asocia (o quita) la solicitud y la inspección de una cotización. Deben ser del mismo cliente. */
export async function asociarCotizacion(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const cotizacionId = idDe(formData, "cotizacion_id");
  const ruta = `/cotizaciones/${cotizacionId}`;

  const { data: c } = await supabase
    .from("cotizaciones")
    .select("cliente_id, solicitud_id")
    .eq("id", cotizacionId)
    .single();
  if (!c) rechazar("/cotizaciones", "Cotización no encontrada.");

  const solicitudCruda = idOpcional(formData, "solicitud_id");
  const inspeccionCruda = idOpcional(formData, "inspeccion_id");
  const solicitudId = await validarVinculo(supabase, "solicitudes", solicitudCruda, c.cliente_id);
  const inspeccionId = await validarVinculo(supabase, "inspecciones", inspeccionCruda, c.cliente_id);
  if (solicitudCruda && !solicitudId) rechazar(ruta, "La solicitud elegida no es del cliente de esta cotización.");
  if (inspeccionCruda && !inspeccionId) rechazar(ruta, "La inspección elegida no es del cliente de esta cotización.");

  const { error } = await supabase
    .from("cotizaciones")
    .update({ solicitud_id: solicitudId, inspeccion_id: inspeccionId })
    .eq("id", cotizacionId);
  if (error) fallo("asociarCotizacion", error);

  revalidatePath(ruta);
  revalidatePath("/cotizaciones");
  if (c.solicitud_id) revalidatePath(`/solicitudes/${c.solicitud_id}`);
  if (solicitudId) revalidatePath(`/solicitudes/${solicitudId}`);
}

// Campos de línea: d_<id> (descripción), c_<id> (cantidad), p_<id> (precio). El botón "eliminar" lleva el id.
export async function guardarCotizacion(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const cotizacionId = idDe(formData, "cotizacion_id");
  const ruta = `/cotizaciones/${cotizacionId}`;

  const { data: cotizacion } = await supabase
    .from("cotizaciones")
    .select("estado")
    .eq("id", cotizacionId)
    .single();
  if (cotizacion?.estado !== "borrador") rechazar(ruta, "Solo se puede editar una cotización en borrador.");

  const eliminar = Number(formData.get("eliminar") ?? 0);

  for (const [clave, valor] of formData.entries()) {
    if (!clave.startsWith("d_")) continue;
    const lineaId = Number(clave.slice(2));
    if (!Number.isInteger(lineaId) || lineaId === eliminar) continue;
    const descripcion = String(valor).trim();
    if (!descripcion) rechazar(ruta, "La descripción de una línea no puede estar vacía.");
    const { error } = await supabase
      .from("cotizacion_lineas")
      .update({
        descripcion,
        cantidad: numero(formData.get(`c_${lineaId}`)),
        precio_unitario: numero(formData.get(`p_${lineaId}`)),
      })
      .eq("id", lineaId)
      .eq("cotizacion_id", cotizacionId);
    if (error) fallo("guardarCotizacion/linea", error);
  }

  if (eliminar) {
    const { error } = await supabase
      .from("cotizacion_lineas")
      .delete()
      .eq("id", eliminar)
      .eq("cotizacion_id", cotizacionId);
    if (error) fallo("guardarCotizacion/eliminar", error);
  }

  const nueva = String(formData.get("nueva_descripcion") ?? "").trim();
  if (nueva) {
    const { error } = await supabase.from("cotizacion_lineas").insert({
      cotizacion_id: cotizacionId,
      descripcion: nueva,
      cantidad: numero(formData.get("nueva_cantidad") || 1),
      precio_unitario: numero(formData.get("nuevo_precio") || 0),
    });
    if (error) fallo("guardarCotizacion/nueva", error);
  }

  const cambios: Record<string, unknown> = {};
  const fecha = String(formData.get("fecha") ?? "");
  if (fecha) cambios.fecha = fecha;
  const vigencia = Number(formData.get("vigencia_dias"));
  if (Number.isInteger(vigencia) && vigencia >= 1 && vigencia <= 365) cambios.vigencia_dias = vigencia;
  if (formData.has("notas")) cambios.notas = String(formData.get("notas") ?? "").trim().slice(0, 2000) || null;
  if (Object.keys(cambios).length) {
    const { error } = await supabase.from("cotizaciones").update(cambios).eq("id", cotizacionId);
    if (error) fallo("guardarCotizacion/datos", error);
  }

  await recalcularSubtotal(supabase, cotizacionId);
  revalidatePath(ruta);
}

export async function cambiarEstadoCotizacion(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const cotizacionId = idDe(formData, "cotizacion_id");
  const nuevo = String(formData.get("estado"));
  const ruta = `/cotizaciones/${cotizacionId}`;

  const { data: c } = await supabase
    .from("cotizaciones")
    .select("estado, subtotal")
    .eq("id", cotizacionId)
    .single();
  if (!c) rechazar("/cotizaciones", "Cotización no encontrada.");

  const permitidas: Record<string, string[]> = {
    borrador: ["enviada", "anulada"],
    enviada: ["aprobada", "rechazada", "anulada"],
    aprobada: ["anulada"],
  };
  if (!permitidas[c.estado]?.includes(nuevo)) rechazar(ruta, "Cambio de estado no permitido.");

  if (nuevo === "enviada" && Number(c.subtotal) <= 0) {
    rechazar(ruta, "La cotización debe tener un subtotal mayor a cero: asigna precios y pulsa Guardar cambios.");
  }

  if (nuevo === "anulada") {
    const { data: facturas } = await supabase
      .from("facturas")
      .select("id")
      .eq("cotizacion_id", cotizacionId)
      .neq("estado", "anulada");
    if (facturas?.length) rechazar(ruta, "No se puede anular: ya hay una factura generada con esta cotización.");
  }

  const cambios: Record<string, unknown> = { estado: nuevo };
  if (nuevo === "aprobada" || nuevo === "rechazada") {
    cambios.respondida_at = new Date().toISOString();
    if (nuevo === "rechazada") {
      cambios.motivo_rechazo = String(formData.get("motivo") ?? "").trim().slice(0, 500) || null;
    }
  }

  const { error } = await supabase.from("cotizaciones").update(cambios).eq("id", cotizacionId);
  if (error) fallo("cambiarEstadoCotizacion", error);

  revalidatePath(ruta);
  revalidatePath("/cotizaciones");
}

export async function responderCotizacion(formData: FormData) {
  const { supabase } = await requireRol("cliente");
  const cotizacionId = idDe(formData, "cotizacion_id");
  const aprobar = String(formData.get("respuesta")) === "aprobar";
  const ruta = `/cotizaciones/${cotizacionId}`;

  const { error } = await supabase.rpc("responder_cotizacion", {
    p_cotizacion: cotizacionId,
    p_aprobar: aprobar,
    p_motivo: aprobar ? null : String(formData.get("motivo") ?? ""),
  });
  if (error) {
    if (error.code === "P0001") rechazar(ruta, error.message);
    fallo("responderCotizacion", error);
  }

  revalidatePath(ruta);
  revalidatePath("/cotizaciones");
}
