"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { EMPLEADOS, fallo, idDe, rechazar, requireRol } from "@/lib/auth";
import { idOpcional, validarVinculo } from "@/lib/vinculos";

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
/** Servicio independiente: cliente y sede propios; solicitud y factura son vínculos opcionales del mismo cliente. */
export async function crearServicioIndependiente(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const ruta = "/servicios/nuevo";
  const sedeId = idDe(formData, "sede_id");
  const solicitudCruda = idOpcional(formData, "solicitud_id");
  const facturaCruda = idOpcional(formData, "factura_id");

  const { data: sede } = await supabase.from("sedes").select("id, cliente_id").eq("id", sedeId).single();
  if (!sede) rechazar(ruta, "Sede no encontrada.");

  const solicitudId = await validarVinculo(supabase, "solicitudes", solicitudCruda, sede.cliente_id);
  if (solicitudCruda && !solicitudId) rechazar(ruta, "La solicitud elegida no pertenece al cliente de la sede.");
  const facturaId = await validarVinculo(supabase, "facturas", facturaCruda, sede.cliente_id);
  if (facturaCruda && !facturaId) rechazar(ruta, "La factura elegida no pertenece al cliente de la sede.");

  const frecuencia = texto(formData, "frecuencia");
  const { data, error } = await supabase
    .from("servicios")
    .insert({
      cliente_id: sede.cliente_id,
      sede_id: sede.id,
      condicion: "independiente",
      solicitud_id: solicitudId,
      factura_id: facturaId,
      frecuencia,
    })
    .select("id")
    .single();
  if (error) fallo("crearServicioIndependiente", error);

  revalidatePath("/servicios");
  if (solicitudId) revalidatePath(`/solicitudes/${solicitudId}`);
  redirect(`/servicios/${data.id}`);
}

/** Asocia (o quita con vacío) la solicitud y la factura de un servicio; deben ser del mismo cliente. */
export async function asociarServicio(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const servicioId = idDe(formData, "servicio_id");
  const ruta = `/servicios/${servicioId}`;

  const { data: s } = await supabase.from("servicios").select("id, cliente_id, solicitud_id").eq("id", servicioId).single();
  if (!s) rechazar("/servicios", "Servicio no encontrado.");

  const solicitudCruda = idOpcional(formData, "solicitud_id");
  const facturaCruda = idOpcional(formData, "factura_id");
  const solicitudId = await validarVinculo(supabase, "solicitudes", solicitudCruda, s.cliente_id);
  if (solicitudCruda && !solicitudId) rechazar(ruta, "La solicitud elegida no es del cliente de este servicio.");
  const facturaId = await validarVinculo(supabase, "facturas", facturaCruda, s.cliente_id);
  if (facturaCruda && !facturaId) rechazar(ruta, "La factura elegida no es del cliente de este servicio.");

  const { error } = await supabase.from("servicios").update({ solicitud_id: solicitudId, factura_id: facturaId }).eq("id", servicioId);
  if (error) fallo("asociarServicio", error);

  revalidatePath(ruta);
  revalidatePath("/servicios");
  if (s.solicitud_id) revalidatePath(`/solicitudes/${s.solicitud_id}`);
  if (solicitudId) revalidatePath(`/solicitudes/${solicitudId}`);
}

export async function cambiarEstadoServicio(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const servicioId = idDe(formData, "servicio_id");
  const nuevo = String(formData.get("estado"));

  const { data: s } = await supabase
    .from("servicios")
    .select("id, estado, receptor_nombre, receptor_firma_url")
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
