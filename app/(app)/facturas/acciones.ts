"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { fallo, idDe, rechazar, requireRol } from "@/lib/auth";
import { idOpcional, validarVinculo } from "@/lib/vinculos";
import { TIPOS_CON_RNC, TIPOS_FACTURA } from "@/lib/ncf";
import { esFechaValida } from "@/lib/agenda/fechas";
import { lineasDeContrato } from "@/lib/facturacion";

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

/** Factura independiente: cliente y sede propios, sin exigir solicitud ni cotización. Solo admin. */
export async function crearFactura(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const ruta = "/facturas/nueva";
  const clienteId = idDe(formData, "cliente_id");
  const sedeId = idOpcional(formData, "sede_id");
  const solicitudId = idOpcional(formData, "solicitud_id");
  const cotizacionId = idOpcional(formData, "cotizacion_id");

  const { data: cliente } = await supabase
    .from("clientes")
    .select("id, requiere_ncf, tipo_ncf")
    .eq("id", clienteId)
    .maybeSingle();
  if (!cliente) rechazar(ruta, "El cliente no existe.");

  if (sedeId) {
    const { data: sede } = await supabase.from("sedes").select("id").eq("id", sedeId).eq("cliente_id", clienteId).maybeSingle();
    if (!sede) rechazar(ruta, "La sede no pertenece al cliente elegido.");
  }
  if (solicitudId && !(await validarVinculo(supabase, "solicitudes", solicitudId, clienteId))) {
    rechazar(ruta, "La solicitud no pertenece al cliente elegido.");
  }
  if (cotizacionId && !(await validarVinculo(supabase, "cotizaciones", cotizacionId, clienteId))) {
    rechazar(ruta, "La cotización no pertenece al cliente elegido.");
  }

  const { data: factura, error } = await supabase
    .from("facturas")
    .insert({
      cliente_id: clienteId,
      sede_id: sedeId,
      solicitud_id: solicitudId,
      cotizacion_id: cotizacionId,
      ncf_tipo: cliente.requiere_ncf ? cliente.tipo_ncf : null,
    })
    .select("id")
    .single();
  if (error) fallo("crearFactura", error);

  let lineas: { factura_id: number; area_id: number | null; descripcion: string; cantidad: number; precio_unitario: number }[] = [];
  if (cotizacionId) {
    const { data: lineasCot, error: eLineas } = await supabase
      .from("cotizacion_lineas")
      .select("area_id, descripcion, cantidad, precio_unitario")
      .eq("cotizacion_id", cotizacionId)
      .order("id");
    if (eLineas) fallo("crearFactura/lineasCotizacion", eLineas);
    lineas = (lineasCot ?? []).map((l) => ({
      factura_id: factura.id,
      area_id: l.area_id,
      descripcion: l.descripcion,
      cantidad: Number(l.cantidad),
      precio_unitario: Number(l.precio_unitario),
    }));
  } else {
    const descripcion = String(formData.get("descripcion") ?? "").trim().slice(0, 300);
    if (descripcion) {
      lineas = [
        {
          factura_id: factura.id,
          area_id: null,
          descripcion,
          cantidad: numero(formData.get("cantidad") || 1),
          precio_unitario: numero(formData.get("precio") || 0),
        },
      ];
    }
  }

  if (lineas.length) {
    const { error: e2 } = await supabase.from("factura_lineas").insert(lineas);
    if (e2) {
      await supabase.from("facturas").delete().eq("id", factura.id);
      fallo("crearFactura/lineas", e2);
    }
    await recalcularSubtotal(supabase, factura.id);
  }

  revalidatePath("/facturas");
  redirect(`/facturas/${factura.id}`);
}

/** Asocia a mano la solicitud, la cotización y el servicio (todos del mismo cliente) o los quita con «Sin asociar». Solo admin. */
export async function asociarFactura(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const facturaId = idDe(formData, "factura_id");
  const ruta = `/facturas/${facturaId}`;

  const { data: factura } = await supabase.from("facturas").select("id, cliente_id").eq("id", facturaId).maybeSingle();
  if (!factura) rechazar("/facturas", "Factura no encontrada.");

  const solicitudId = idOpcional(formData, "solicitud_id");
  const cotizacionId = idOpcional(formData, "cotizacion_id");
  const servicioId = idOpcional(formData, "servicio_id");

  if (solicitudId && !(await validarVinculo(supabase, "solicitudes", solicitudId, factura.cliente_id))) {
    rechazar(ruta, "La solicitud no pertenece al cliente de la factura.");
  }
  if (cotizacionId && !(await validarVinculo(supabase, "cotizaciones", cotizacionId, factura.cliente_id))) {
    rechazar(ruta, "La cotización no pertenece al cliente de la factura.");
  }
  if (servicioId && !(await validarVinculo(supabase, "servicios", servicioId, factura.cliente_id))) {
    rechazar(ruta, "El servicio no pertenece al cliente de la factura.");
  }

  const { error } = await supabase
    .from("facturas")
    .update({ solicitud_id: solicitudId, cotizacion_id: cotizacionId })
    .eq("id", facturaId);
  if (error) fallo("asociarFactura", error);

  let liberar = supabase.from("servicios").update({ factura_id: null }).eq("factura_id", facturaId);
  if (servicioId) liberar = liberar.neq("id", servicioId);
  const { error: e2 } = await liberar;
  if (e2) fallo("asociarFactura/liberar", e2);

  if (servicioId) {
    const { error: e3 } = await supabase.from("servicios").update({ factura_id: facturaId }).eq("id", servicioId);
    if (e3) fallo("asociarFactura/servicio", e3);
  }

  revalidatePath(ruta);
  revalidatePath("/servicios");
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
    .select("estado, subtotal, ncf_tipo, clientes(rnc)")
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
    const rnc = (f.clientes as any)?.rnc;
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

  revalidatePath(`/facturas/${facturaId}`);
  revalidatePath("/facturas");
}

/** Factura de un contrato (mensual o bajo demanda): cobra las visitas marcadas y las enlaza a la factura. Solo admin. */
export async function generarFacturaContrato(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const contratoId = idDe(formData, "contrato_id");
  const desde = String(formData.get("desde") ?? "");
  const hasta = String(formData.get("hasta") ?? "");
  const ruta = `/facturas/mensual?${new URLSearchParams({ contrato: String(contratoId), desde, hasta })}`;

  if (!esFechaValida(desde) || !esFechaValida(hasta) || hasta < desde) rechazar(ruta, "Elige un rango de fechas válido.");

  const { data: contrato } = await supabase
    .from("contratos")
    .select("id, cliente_id, sede_id, modalidad_cobro, tarifa, impuesto_pct, clientes(requiere_ncf, tipo_ncf)")
    .eq("id", contratoId)
    .maybeSingle();
  if (!contrato) rechazar("/facturas/mensual", "El contrato no existe.");

  const ids = [...new Set(formData.getAll("visitas").map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  let visitas: any[] = [];
  if (ids.length) {
    const { data, error } = await supabase
      .from("servicio_visitas")
      .select("id, fecha, servicios!inner(contrato_id, sedes(nombre))")
      .in("id", ids)
      .eq("servicios.contrato_id", contratoId)
      .eq("estado", "realizada")
      .is("factura_id", null)
      .gte("fecha", desde)
      .lte("fecha", hasta)
      .order("fecha");
    if (error) fallo("generarFacturaContrato/visitas", error);
    visitas = data ?? [];
    if (visitas.length !== ids.length) {
      rechazar(ruta, "Alguna de las visitas marcadas ya no está disponible (ya se facturó o no es de este contrato). Revisa la lista.");
    }
  }
  if (contrato.modalidad_cobro !== "cuota_fija" && !visitas.length) rechazar(ruta, "Marca al menos una visita para facturar.");

  const { data: cruces, error: eCruces } = await supabase
    .from("facturas")
    .select("numero, periodo_desde, periodo_hasta")
    .eq("contrato_id", contratoId)
    .neq("estado", "anulada")
    .lte("periodo_desde", hasta)
    .gte("periodo_hasta", desde);
  if (eCruces) fallo("generarFacturaContrato/cruces", eCruces);
  if (cruces?.length && !formData.get("confirmar_cruce")) {
    rechazar(ruta, `El rango se cruza con la factura ${cruces[0].numero ?? ""} de este contrato. Marca «Confirmo que quiero facturar de todos modos» para continuar.`);
  }

  const lineas = lineasDeContrato(
    contrato.modalidad_cobro,
    Number(contrato.tarifa),
    visitas.map((v) => ({ fecha: v.fecha as string, sede: v.servicios?.sedes?.nombre ?? null })),
    desde,
    hasta,
  );
  const cliente: any = contrato.clientes;

  const { data: factura, error } = await supabase
    .from("facturas")
    .insert({
      solicitud_id: null,
      cliente_id: contrato.cliente_id,
      sede_id: contrato.sede_id,
      contrato_id: contratoId,
      periodo_desde: desde,
      periodo_hasta: hasta,
      impuesto_pct: contrato.impuesto_pct,
      ncf_tipo: cliente?.requiere_ncf ? cliente.tipo_ncf : null,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") rechazar(ruta, "Ya existe una factura de este contrato para ese mismo período.");
    fallo("generarFacturaContrato", error);
  }

  const deshacer = async () => {
    await supabase.from("servicio_visitas").update({ factura_id: null }).eq("factura_id", factura.id);
    await supabase.from("facturas").delete().eq("id", factura.id);
  };

  if (lineas.length) {
    const { error: e2 } = await supabase.from("factura_lineas").insert(
      lineas.map((l) => ({ factura_id: factura.id, descripcion: l.descripcion, cantidad: l.cantidad, precio_unitario: l.precio })),
    );
    if (e2) {
      await deshacer();
      fallo("generarFacturaContrato/lineas", e2);
    }
  }

  if (ids.length) {
    const { data: marcadas, error: e3 } = await supabase
      .from("servicio_visitas")
      .update({ factura_id: factura.id })
      .in("id", ids)
      .is("factura_id", null)
      .select("id");
    if (e3) {
      await deshacer();
      fallo("generarFacturaContrato/marcar", e3);
    }
    if ((marcadas ?? []).length !== ids.length) {
      await deshacer();
      rechazar(ruta, "Otra persona facturó alguna de las visitas mientras tanto. Revisa la lista e inténtalo de nuevo.");
    }
  }

  await recalcularSubtotal(supabase, factura.id);
  revalidatePath("/facturas");
  revalidatePath("/servicios/pendientes");
  redirect(`/facturas/${factura.id}`);
}
