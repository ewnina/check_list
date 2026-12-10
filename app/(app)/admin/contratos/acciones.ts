"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { fallo, idDe, rechazar, requireRol } from "@/lib/auth";
import { CAMPOS_CONTRATO, estadoContrato, leerContrato, primerDiaDeMes } from "@/lib/contratos";
import { hoyISO } from "@/lib/agenda/servidor";

type Supabase = Awaited<ReturnType<typeof requireRol>>["supabase"];

function volverAlFormulario(ruta: string, formData: FormData, mensaje: string): never {
  const q = new URLSearchParams();
  for (const campo of CAMPOS_CONTRATO) {
    const valor = formData.get(campo);
    if (valor !== null) q.set(campo, String(valor));
  }
  q.set("devuelto", "1");
  rechazar(`${ruta}?${q}`, mensaje);
}

/** La sede debe pertenecer al cliente del contrato. */
async function sedeDelCliente(supabase: Supabase, sedeId: number, clienteId: number) {
  const { data } = await supabase.from("sedes").select("id").eq("id", sedeId).eq("cliente_id", clienteId).maybeSingle();
  return !!data;
}

export async function crearContrato(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const volver: (m: string) => never = (m) => volverAlFormulario("/admin/contratos/nuevo", formData, m);

  const r = leerContrato(formData);
  if ("error" in r) volver(r.error);
  const d = r.datos;

  const { data: cliente } = await supabase.from("clientes").select("id").eq("id", d.cliente_id).maybeSingle();
  if (!cliente) volver("El cliente no existe.");
  if (d.sede_id && !(await sedeDelCliente(supabase, d.sede_id, d.cliente_id))) volver("La sede no pertenece al cliente.");

  const { data, error } = await supabase.from("contratos").insert(d).select("id").single();
  if (error) fallo("crearContrato", error);

  revalidatePath("/admin/contratos");
  redirect(`/admin/contratos/${data.id}`);
}

export async function guardarContrato(formData: FormData) {
  const { supabase } = await requireRol("admin");
  const id = idDe(formData, "contrato_id");
  const ruta = `/admin/contratos/${id}`;
  const volver: (m: string) => never = (m) => volverAlFormulario(ruta, formData, m);

  const { data: actual } = await supabase.from("contratos").select("id, cliente_id").eq("id", id).maybeSingle();
  if (!actual) rechazar("/admin/contratos", "El contrato no existe.");

  // El cliente de un contrato no se cambia: ya puede tener servicios y facturas.
  formData.set("cliente_id", String(actual.cliente_id));
  const r = leerContrato(formData);
  if ("error" in r) volver(r.error);
  const d = r.datos;
  if (d.sede_id && !(await sedeDelCliente(supabase, d.sede_id, actual.cliente_id))) volver("La sede no pertenece al cliente.");

  const { cliente_id: _cliente, ...cambios } = d;
  const { error } = await supabase.from("contratos").update(cambios).eq("id", id);
  if (error) fallo("guardarContrato", error);

  revalidatePath("/admin/contratos");
  revalidatePath(ruta);
  redirect(`${ruta}?guardado=1`);
}

async function cargarContratoVigente(supabase: Supabase, id: number, ruta: string) {
  const { data: contrato } = await supabase
    .from("contratos")
    .select("id, cliente_id, sede_id, nombre, vigente_desde, vigente_hasta, activo")
    .eq("id", id)
    .maybeSingle();
  if (!contrato) rechazar("/admin/contratos", "El contrato no existe.");
  return { contrato, ruta };
}

/** Crea una solicitud de origen «contrato» y abre su checklist de evaluación (sin cotización ni factura). */
export async function nuevaEvaluacionContrato(formData: FormData) {
  const { supabase, user } = await requireRol("admin", "supervisor");
  const id = idDe(formData, "contrato_id");
  const ruta = `/admin/contratos/${id}`;
  const { contrato } = await cargarContratoVigente(supabase, id, ruta);

  if (estadoContrato(contrato, hoyISO()) !== "vigente") rechazar(ruta, "El contrato no está vigente.");

  let sedeId = contrato.sede_id as number | null;
  if (!sedeId) {
    sedeId = Number(formData.get("sede_id"));
    if (!Number.isInteger(sedeId) || sedeId <= 0) rechazar(ruta, "Elige la sede que se evaluará.");
    if (!(await sedeDelCliente(supabase, sedeId, contrato.cliente_id))) rechazar(ruta, "La sede no pertenece al cliente del contrato.");
  }

  const { data: solicitud, error } = await supabase
    .from("solicitudes")
    .insert({
      cliente_id: contrato.cliente_id,
      sede_id: sedeId,
      contrato_id: contrato.id,
      origen: "contrato",
      descripcion: `Evaluación del contrato ${contrato.nombre}`,
      estado: "en_evaluacion",
    })
    .select("id")
    .single();
  if (error) fallo("nuevaEvaluacionContrato/solicitud", error);

  const { data: evaluacion, error: e2 } = await supabase
    .from("evaluaciones")
    .insert({ solicitud_id: solicitud.id, team_lider_id: user.id })
    .select("id")
    .single();
  if (e2) fallo("nuevaEvaluacionContrato/evaluacion", e2);

  revalidatePath("/solicitudes");
  revalidatePath(ruta);
  redirect(`/evaluaciones/${evaluacion.id}`);
}

/** Abre (o devuelve) el servicio de contrato de un mes; las visitas del mes viven dentro de él. */
export async function abrirServicioMes(formData: FormData) {
  const { supabase } = await requireRol("admin", "supervisor");
  const id = idDe(formData, "contrato_id");
  const ruta = `/admin/contratos/${id}`;

  const periodo = primerDiaDeMes(String(formData.get("periodo") ?? ""));
  if (!periodo) rechazar(ruta, "Elige el mes del servicio.");
  const sedeTexto = String(formData.get("sede_id") ?? "");
  const sede = sedeTexto ? Number(sedeTexto) : null;
  if (sede !== null && (!Number.isInteger(sede) || sede <= 0)) rechazar(ruta, "La sede no es válida.");

  const { data, error } = await supabase.rpc("servicio_de_contrato", { p_contrato: id, p_sede: sede, p_periodo: periodo });
  if (error) {
    if (error.code === "P0001") rechazar(ruta, error.message);
    fallo("abrirServicioMes", error);
  }

  revalidatePath(ruta);
  revalidatePath("/servicios");
  redirect(`/servicios/${data}`);
}
