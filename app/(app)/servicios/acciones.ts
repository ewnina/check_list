"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { EMPLEADOS, fallo, idDe, rechazar, requireRol } from "@/lib/auth";

type Supabase = Awaited<ReturnType<typeof requireRol>>["supabase"];

const GESTORES = ["admin", "supervisor"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texto(formData: FormData, campo: string) {
  return String(formData.get(campo) ?? "").trim() || null;
}

function obligatorio(formData: FormData, campo: string, etiqueta: string) {
  const valor = texto(formData, campo);
  if (!valor) throw new Error(`${etiqueta} es obligatorio`);
  return valor;
}

async function servicioEditable(supabase: Supabase, servicioId: number) {
  const { data } = await supabase
    .from("servicios")
    .select("id, estado, sede_id")
    .eq("id", servicioId)
    .single();
  if (!data) throw new Error("Servicio no encontrado");
  if (data.estado === "terminado") throw new Error("El servicio ya fue finalizado");
  return data;
}

async function servicioDeVisita(supabase: Supabase, visitaId: number) {
  const { data } = await supabase
    .from("servicio_visitas")
    .select("servicio_id")
    .eq("id", visitaId)
    .single();
  if (!data) throw new Error("Visita no encontrada");
  return servicioEditable(supabase, data.servicio_id);
}

async function validarArea(supabase: Supabase, areaId: number, sedeId: number | null) {
  const { data } = await supabase
    .from("areas")
    .select("id")
    .eq("id", areaId)
    .eq("sede_id", sedeId ?? -1)
    .single();
  if (!data) throw new Error("El área no pertenece a la sede del servicio");
}

function revalidar(servicioId: number) {
  revalidatePath(`/servicios/${servicioId}`);
}

// ---------- Alta y estados ----------
export async function crearServicio(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const facturaId = idDe(formData, "factura_id");

  const { data: factura } = await supabase
    .from("facturas")
    .select("id, estado, solicitud_id, cliente_id, solicitudes(sede_id, frecuencia)")
    .eq("id", facturaId)
    .single();
  if (!factura) throw new Error("Factura no encontrada");
  if (factura.estado !== "emitida" && factura.estado !== "pagada") {
    throw new Error("La factura debe estar emitida o pagada para iniciar el servicio");
  }

  const { data: existente } = await supabase
    .from("servicios")
    .select("id")
    .or(`factura_id.eq.${facturaId},solicitud_id.eq.${factura.solicitud_id}`)
    .limit(1)
    .maybeSingle();
  if (existente) redirect(`/servicios/${existente.id}`);

  const sol: any = factura.solicitudes;
  const { data, error } = await supabase
    .from("servicios")
    .insert({
      factura_id: facturaId,
      cliente_id: factura.cliente_id,
      solicitud_id: factura.solicitud_id,
      condicion: "factura",
      sede_id: sol?.sede_id ?? null,
      frecuencia: sol?.frecuencia ?? null,
    })
    .select("id")
    .single();
  if (error) fallo("crearServicio", error);

  const { error: e2 } = await supabase
    .from("solicitudes")
    .update({ estado: "en_servicio" })
    .eq("id", factura.solicitud_id);
  if (e2) fallo("crearServicio/solicitud", e2);

  revalidatePath(`/solicitudes/${factura.solicitud_id}`);
  revalidatePath("/servicios");
  redirect(`/servicios/${data.id}`);
}

/** Servicio ejecutado antes de tener cotización o factura: lo autoriza un admin o supervisor con un motivo. */
export async function iniciarServicioAutorizado(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const solicitudId = idDe(formData, "solicitud_id");
  const ruta = `/solicitudes/${solicitudId}?paso=servicio`;
  const motivo = String(formData.get("motivo") ?? "").trim().slice(0, 500);
  if (motivo.length < 5) rechazar(ruta, "Escribe el motivo de la autorización (mínimo 5 caracteres).");

  const { data, error } = await supabase.rpc("iniciar_servicio_autorizado", { p_solicitud: solicitudId, p_motivo: motivo });
  if (error) {
    if (error.code === "P0001") rechazar(ruta, error.message);
    fallo("iniciarServicioAutorizado", error);
  }

  revalidatePath(`/solicitudes/${solicitudId}`);
  revalidatePath("/servicios");
  redirect(`/servicios/${data}`);
}

export async function cambiarEstadoServicio(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const servicioId = idDe(formData, "servicio_id");
  const nuevo = String(formData.get("estado"));

  const { data: s } = await supabase
    .from("servicios")
    .select("id, estado, receptor_nombre, receptor_firma_url, solicitud_id")
    .eq("id", servicioId)
    .single();
  if (!s) throw new Error("Servicio no encontrado");

  const permitidas: Record<string, string[]> = {
    programado: ["en_curso"],
    en_curso: ["terminado"],
  };
  const ruta = `/servicios/${servicioId}`;
  if (!permitidas[s.estado]?.includes(nuevo)) rechazar(ruta, "Cambio de estado no permitido");

  if (nuevo === "terminado") {
    const { data: visitas, error: eVisitas } = await supabase
      .from("servicio_visitas")
      .select("id")
      .eq("servicio_id", servicioId)
      .eq("estado", "realizada")
      .limit(1);
    if (eVisitas) fallo("cambiarEstadoServicio/visitas", eVisitas);
    if (!visitas?.length) {
      rechazar(ruta, "Registra al menos una visita realizada (fecha y turno) antes de finalizar. Si hay visitas programadas, márcalas como realizadas.");
    }
    if (!s.receptor_nombre) {
      rechazar(ruta, "Falta el nombre del receptor: escríbelo en Información general y pulsa Guardar.");
    }
    if (!s.receptor_firma_url) rechazar(ruta, "Falta la firma del receptor: dibújala y pulsa Guardar firma.");
  }

  const { error } = await supabase.from("servicios").update({ estado: nuevo }).eq("id", servicioId);
  if (error) fallo("cambiarEstadoServicio", error);

  if (nuevo === "terminado") {
    const solicitudId = s.solicitud_id;
    if (solicitudId) {
      const { error: e2 } = await supabase
        .from("solicitudes")
        .update({ estado: "completada" })
        .eq("id", solicitudId);
      if (e2) fallo("cambiarEstadoServicio/solicitud", e2);
      revalidatePath(`/solicitudes/${solicitudId}`);
    }
  }

  revalidar(servicioId);
  revalidatePath("/servicios");
}

// ---------- Personal ----------
export async function agregarPersonal(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const servicioId = idDe(formData, "servicio_id");
  await servicioEditable(supabase, servicioId);

  const perfilId = String(formData.get("perfil_id") ?? "");
  const funcion = String(formData.get("funcion") ?? "");
  if (!UUID.test(perfilId) || !["supervisor", "aplicador"].includes(funcion)) {
    throw new Error("Datos inválidos");
  }

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("rol")
    .eq("id", perfilId)
    .single();
  if (!perfil || perfil.rol === "cliente") throw new Error("Solo se puede asignar personal de la empresa");

  const { error } = await supabase
    .from("servicio_personal")
    .upsert({ servicio_id: servicioId, perfil_id: perfilId, funcion }, { onConflict: "servicio_id,perfil_id,funcion", ignoreDuplicates: true });
  if (error) fallo("agregarPersonal", error);
  revalidar(servicioId);
}

export async function quitarPersonal(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const servicioId = idDe(formData, "servicio_id");
  await servicioEditable(supabase, servicioId);

  const { error } = await supabase
    .from("servicio_personal")
    .delete()
    .eq("servicio_id", servicioId)
    .eq("perfil_id", String(formData.get("perfil_id") ?? ""))
    .eq("funcion", String(formData.get("funcion") ?? ""));
  if (error) fallo("quitarPersonal", error);
  revalidar(servicioId);
}

// ---------- Visitas ----------
export async function agregarVisita(formData: FormData) {
  const { supabase } = await requireRol(...EMPLEADOS);
  const servicioId = idDe(formData, "servicio_id");
  await servicioEditable(supabase, servicioId);

  const fecha = obligatorio(formData, "fecha", "La fecha");
  const turno = String(formData.get("turno"));
  if (!["dia", "noche"].includes(turno)) throw new Error("Turno inválido");

  const { error } = await supabase
    .from("servicio_visitas")
    .insert({ servicio_id: servicioId, fecha, turno, estado: "realizada" });
  if (error) fallo("agregarVisita", error);
  revalidar(servicioId);
}

export async function marcarVisitaRealizada(formData: FormData) {
  const { supabase } = await requireRol(...EMPLEADOS);
  const visitaId = idDe(formData, "visita_id");
  const servicio = await servicioDeVisita(supabase, visitaId);

  const { error } = await supabase
    .from("servicio_visitas")
    .update({ estado: "realizada" })
    .eq("id", visitaId)
    .in("estado", ["programada", "reprogramada"]);
  if (error) fallo("marcarVisitaRealizada", error);
  revalidar(servicio.id);
  revalidatePath("/agenda");
}

export async function eliminarVisita(formData: FormData) {
  const { supabase } = await requireRol(...EMPLEADOS);
  const visitaId = idDe(formData, "visita_id");
  const servicio = await servicioDeVisita(supabase, visitaId);

  const { error } = await supabase.from("servicio_visitas").delete().eq("id", visitaId);
  if (error) fallo("eliminarVisita", error);
  revalidar(servicio.id);
}

// ---------- Aplicaciones ----------
export async function registrarAplicacion(formData: FormData) {
  const { supabase } = await requireRol(...EMPLEADOS);
  const visitaId = idDe(formData, "visita_id");
  const servicio = await servicioDeVisita(supabase, visitaId);

  const areaRaw = texto(formData, "area_id");
  if (areaRaw) await validarArea(supabase, Number(areaRaw), servicio.sede_id);

  const producto = obligatorio(formData, "producto", "El producto");
  let ingrediente = texto(formData, "ingrediente_activo");
  let dosis = texto(formData, "dosis");
  let metodo = texto(formData, "metodo");

  // Si el producto está en el catálogo, completa lo que se haya dejado vacío.
  if (!ingrediente || !dosis || !metodo) {
    const { data: catalogo } = await supabase
      .from("productos")
      .select("ingrediente_activo, dosis_sugerida, metodo")
      .ilike("nombre", producto.replace(/[%_\\]/g, (m) => "\\" + m))
      .eq("activo", true)
      .limit(1)
      .maybeSingle();
    if (catalogo) {
      ingrediente ??= catalogo.ingrediente_activo;
      dosis ??= catalogo.dosis_sugerida;
      metodo ??= catalogo.metodo;
    }
  }

  const { error } = await supabase.from("aplicaciones").insert({
    visita_id: visitaId,
    area_id: areaRaw ? Number(areaRaw) : null,
    producto,
    ingrediente_activo: ingrediente,
    dosis,
    plaga_objetivo: texto(formData, "plaga_objetivo"),
    metodo,
  });
  if (error) fallo("registrarAplicacion", error);
  revalidar(servicio.id);
}

export async function eliminarAplicacion(formData: FormData) {
  const { supabase } = await requireRol(...EMPLEADOS);
  const visitaId = idDe(formData, "visita_id");
  const servicio = await servicioDeVisita(supabase, visitaId);

  const { error } = await supabase
    .from("aplicaciones")
    .delete()
    .eq("id", idDe(formData, "aplicacion_id"))
    .eq("visita_id", visitaId);
  if (error) fallo("eliminarAplicacion", error);
  revalidar(servicio.id);
}

// ---------- Hallazgos y fotos ----------
export async function registrarHallazgo(formData: FormData) {
  const { supabase, user } = await requireRol(...EMPLEADOS);
  const visitaId = idDe(formData, "visita_id");
  const servicio = await servicioDeVisita(supabase, visitaId);

  const areaId = idDe(formData, "area_id");
  await validarArea(supabase, areaId, servicio.sede_id);

  const supervisorRaw = texto(formData, "supervisor_id");
  if (supervisorRaw && !UUID.test(supervisorRaw)) throw new Error("Datos inválidos");

  const { error } = await supabase.from("hallazgos").insert({
    visita_id: visitaId,
    area_id: areaId,
    hallazgo: obligatorio(formData, "hallazgo", "El hallazgo"),
    recomendacion: texto(formData, "recomendacion"),
    supervisor_id: supervisorRaw ?? user.id,
    receptor_nombre: texto(formData, "receptor_nombre"),
  });
  if (error) fallo("registrarHallazgo", error);
  revalidar(servicio.id);
}

export async function eliminarHallazgo(formData: FormData) {
  const { supabase } = await requireRol(...EMPLEADOS);
  const visitaId = idDe(formData, "visita_id");
  const servicio = await servicioDeVisita(supabase, visitaId);

  const { error } = await supabase
    .from("hallazgos")
    .delete()
    .eq("id", idDe(formData, "hallazgo_id"))
    .eq("visita_id", visitaId);
  if (error) fallo("eliminarHallazgo", error);
  revalidar(servicio.id);
}

// Llamada desde el cliente después de subir la imagen al bucket `evidencias`.
export async function registrarFoto(servicioId: number, hallazgoId: number, storagePath: string) {
  const { supabase } = await requireRol(...EMPLEADOS);
  await servicioEditable(supabase, servicioId);

  const prefijo = `servicio_${servicioId}/hallazgo_${hallazgoId}/`;
  if (!storagePath.startsWith(prefijo) || storagePath.includes("..")) throw new Error("Ruta de foto inválida");

  const { data: hallazgo } = await supabase
    .from("hallazgos")
    .select("id, servicio_visitas(servicio_id)")
    .eq("id", hallazgoId)
    .single();
  if ((hallazgo?.servicio_visitas as any)?.servicio_id !== servicioId) throw new Error("Hallazgo no encontrado");

  const { error } = await supabase
    .from("hallazgo_fotos")
    .insert({ hallazgo_id: hallazgoId, storage_path: storagePath });
  if (error) fallo("registrarFoto", error);
  revalidar(servicioId);
}

// ---------- Receptor y firma ----------
export async function guardarReceptor(formData: FormData) {
  const { supabase } = await requireRol(...EMPLEADOS);
  const servicioId = idDe(formData, "servicio_id");
  await servicioEditable(supabase, servicioId);

  const { error } = await supabase
    .from("servicios")
    .update({
      receptor_nombre: texto(formData, "receptor_nombre"),
      frecuencia: texto(formData, "frecuencia"),
    })
    .eq("id", servicioId);
  if (error) fallo("guardarReceptor", error);
  revalidar(servicioId);
}

export async function registrarFirma(servicioId: number, storagePath: string) {
  const { supabase } = await requireRol(...EMPLEADOS);
  await servicioEditable(supabase, servicioId);

  if (!storagePath.startsWith(`servicio_${servicioId}/firma_`) || storagePath.includes("..")) {
    throw new Error("Ruta de firma inválida");
  }
  const { error } = await supabase
    .from("servicios")
    .update({ receptor_firma_url: storagePath })
    .eq("id", servicioId);
  if (error) fallo("registrarFirma", error);
  revalidar(servicioId);
}
