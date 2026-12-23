import type { requireSesion } from "@/lib/auth";
import { rechazar } from "@/lib/auth";
import { detectarConflicto, type EventoConflicto } from "./conflictos";
import { CAMPOS_FORM, paramsDe } from "./formulario";
import { generarOcurrencias, leerRegla } from "./recurrencia";
import type { Equipo, ReglaRecurrencia, Turno } from "./tipos";

type Supabase = Awaited<ReturnType<typeof requireSesion>>["supabase"];

export const hoyISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });

/** Código de error que lanzan los triggers de conflicto de la base de datos. */
export function mensajeConflictoDb(error: { code?: string; message: string }): string | null {
  return error.code === "AG001" ? error.message : null;
}

/** Vuelve al formulario con todo lo escrito (en la URL) y el aviso del conflicto o de la validación. */
export function volverAlFormulario(ruta: string, formData: FormData, mensaje: string): never {
  const q = paramsDe(formData, CAMPOS_FORM).toString();
  rechazar(q ? `${ruta}?${q}` : ruta, mensaje);
}

/** Eventos con hora que ya ocupan la agenda entre dos fechas (sin canceladas). `ignorar` excluye eventos que se van a reemplazar. */
export async function cargarExistentes(
  supabase: Supabase,
  desde: string,
  hasta: string,
  ignorar: Set<string> = new Set(),
): Promise<EventoConflicto[]> {
  const [visitas, actividades] = await Promise.all([
    supabase
      .from("servicio_visitas")
      .select("id, fecha, hora_inicio, hora_fin, equipo, estado, servicios(sedes(nombre), clientes(nombre))")
      .gte("fecha", desde)
      .lte("fecha", hasta)
      .neq("estado", "cancelada")
      .not("hora_inicio", "is", null)
      .limit(5000),
    supabase
      .from("actividades")
      .select("id, titulo, tipo, fecha, hora_inicio, hora_fin, equipo, estado")
      .gte("fecha", desde)
      .lte("fecha", hasta)
      .neq("estado", "cancelada")
      .not("hora_inicio", "is", null)
      .limit(5000),
  ]);
  if (visitas.error || actividades.error) {
    console.error("[agenda/existentes]", visitas.error?.message ?? actividades.error?.message);
    throw new Error("No se pudo revisar la agenda.");
  }

  const eventos: EventoConflicto[] = [];
  for (const v of (visitas.data ?? []) as any[]) {
    if (ignorar.has(`v${v.id}`)) continue;
    eventos.push({
      id: `v${v.id}`,
      fecha: v.fecha,
      horaInicio: v.hora_inicio,
      horaFin: v.hora_fin,
      equipo: v.equipo as Equipo,
      esReunion: false,
      estado: v.estado,
      etiqueta: v.servicios?.clientes?.nombre ?? v.servicios?.sedes?.nombre ?? "otro servicio",
    });
  }
  for (const a of (actividades.data ?? []) as any[]) {
    if (ignorar.has(`a${a.id}`)) continue;
    eventos.push({
      id: `a${a.id}`,
      fecha: a.fecha,
      horaInicio: a.hora_inicio,
      horaFin: a.hora_fin,
      equipo: a.equipo as Equipo,
      esReunion: a.tipo === "reunion",
      estado: a.estado,
      etiqueta: a.titulo,
    });
  }
  return eventos;
}

export type Programacion = {
  id: number;
  servicio_id: number | null;
  contrato_id?: number | null;
  sede_id?: number | null;
  regla: unknown;
  hora_inicio: string | null;
  hora_fin: string | null;
  turno: Turno;
  equipo: Equipo;
  vigente_desde: string;
  vigente_hasta: string | null;
  generada_hasta: string | null;
  activa?: boolean;
};

export type FilaVisita = {
  servicio_id: number;
  programacion_id: number;
  fecha: string;
  turno: Turno;
  hora_inicio: string | null;
  hora_fin: string | null;
  equipo: Equipo;
  estado: "programada";
};

/** Servicio de contrato de cada mes ('YYYY-MM' → id). Crea los servicios del mes que no existan. */
export async function resolverServiciosContrato(
  supabase: Supabase,
  contratoId: number,
  sedeId: number | null,
  fechas: string[],
): Promise<{ error: string } | { servicios: Map<string, number> }> {
  const servicios = new Map<string, number>();
  for (const mes of [...new Set(fechas.map((f) => f.slice(0, 7)))].sort()) {
    const { data, error } = await supabase.rpc("servicio_de_contrato", {
      p_contrato: contratoId,
      p_sede: sedeId,
      p_periodo: `${mes}-01`,
    });
    if (error) {
      if (error.code === "P0001") return { error: error.message };
      console.error("[agenda/servicio_de_contrato]", error.message);
      return { error: "No se pudo abrir el servicio del mes del contrato." };
    }
    servicios.set(mes, data as number);
  }
  return { servicios };
}

/**
 * Calcula las visitas que faltan de una programación entre `desde` y `hasta` y verifica los conflictos
 * (sin tocar la base de datos). `ocupadas` son fechas que ya tienen una visita de esta programación.
 */
export async function planificarVisitas(
  supabase: Supabase,
  prog: Programacion,
  regla: ReglaRecurrencia,
  desde: string,
  hasta: string,
  ignorar: Set<string>,
  ocupadas: Set<string>,
): Promise<{ error: string } | { filas: FilaVisita[] }> {
  let ini = desde > prog.vigente_desde ? desde : prog.vigente_desde;
  let fin = prog.vigente_hasta && prog.vigente_hasta < hasta ? prog.vigente_hasta : hasta;
  if (prog.contrato_id) {
    // Las visitas de un contrato no pueden salirse de su vigencia.
    const { data: contrato } = await supabase.from("contratos").select("vigente_desde, vigente_hasta, activo").eq("id", prog.contrato_id).maybeSingle();
    if (!contrato || !contrato.activo) return { error: "El contrato no existe o no está activo." };
    if (contrato.vigente_desde > ini) ini = contrato.vigente_desde;
    if (contrato.vigente_hasta && contrato.vigente_hasta < fin) fin = contrato.vigente_hasta;
  }
  const fechas = generarOcurrencias(regla, ini, fin).filter((f) => !ocupadas.has(f));
  if (!fechas.length) return { filas: [] };

  const existentes = await cargarExistentes(supabase, fechas[0], fechas[fechas.length - 1], ignorar);
  const nuevos: EventoConflicto[] = fechas.map((fecha, i) => ({
    id: `n${i}`,
    fecha,
    horaInicio: prog.hora_inicio,
    horaFin: prog.hora_fin,
    equipo: prog.equipo,
    esReunion: false,
    estado: "programada",
    etiqueta: "esta programación",
  }));
  const choque = detectarConflicto(nuevos, existentes);
  if (!choque.ok) return { error: choque.mensaje };

  let servicioDe = (_fecha: string) => prog.servicio_id as number;
  if (prog.contrato_id) {
    const r = await resolverServiciosContrato(supabase, prog.contrato_id, prog.sede_id ?? null, fechas);
    if ("error" in r) return { error: r.error };
    servicioDe = (fecha) => r.servicios.get(fecha.slice(0, 7)) as number;
  }

  return {
    filas: fechas.map((fecha) => ({
      servicio_id: servicioDe(fecha),
      programacion_id: prog.id,
      fecha,
      turno: prog.turno,
      hora_inicio: prog.hora_inicio,
      hora_fin: prog.hora_fin,
      equipo: prog.equipo,
      estado: "programada" as const,
    })),
  };
}

export async function insertarVisitas(supabase: Supabase, filas: FilaVisita[]): Promise<string | null> {
  if (!filas.length) return null;
  const { error } = await supabase.from("servicio_visitas").insert(filas);
  if (!error) return null;
  const conflicto = mensajeConflictoDb(error);
  if (conflicto) return conflicto;
  console.error("[agenda/insertarVisitas]", error.message);
  return "No se pudieron crear las visitas. Inténtalo de nuevo.";
}

export function reglaGuardada(valor: unknown): ReglaRecurrencia | null {
  const r = leerRegla(valor);
  return "regla" in r ? r.regla : null;
}

/** Comprueba que todos los perfiles existan y no sean clientes. */
/** Cliente y sedes de un evento «Check list»: las sedes deben ser del cliente. Devuelve el nombre del cliente o un mensaje de error. */
export async function validarSedesCliente(
  supabase: Supabase,
  clienteId: number,
  sedeIds: number[],
): Promise<{ cliente: string } | { error: string }> {
  const [cliente, sedes] = await Promise.all([
    supabase.from("clientes").select("nombre").eq("id", clienteId).maybeSingle(),
    supabase.from("sedes").select("id").eq("cliente_id", clienteId).in("id", sedeIds),
  ]);
  if (cliente.error || sedes.error) {
    console.error("[agenda/sedes]", cliente.error?.message ?? sedes.error?.message);
    return { error: "No se pudo validar el cliente y las sedes." };
  }
  if (!cliente.data) return { error: "El cliente no existe." };
  if ((sedes.data ?? []).length !== sedeIds.length) return { error: "Alguna sede no pertenece al cliente elegido." };
  return { cliente: cliente.data.nombre as string };
}

/** Solicitudes que se pueden agendar (abiertas), más la indicada aunque ya esté cerrada. */
export async function cargarSolicitudesAgenda(supabase: Supabase, incluirId: number | null) {
  const columnas = "id, descripcion, fecha_preferida, clientes(nombre), sedes(nombre)";
  const [abiertas, actual] = await Promise.all([
    supabase.from("solicitudes").select(columnas).in("estado", ["pendiente", "en_evaluacion", "evaluada"]).order("id", { ascending: false }).limit(200),
    incluirId ? supabase.from("solicitudes").select(columnas).eq("id", incluirId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const filas = [...((abiertas.data ?? []) as any[])];
  if (actual.data && !filas.some((s) => s.id === (actual.data as any).id)) filas.unshift(actual.data);
  return filas.map((s) => ({
    id: s.id as number,
    texto: `#${s.id} · ${s.clientes?.nombre ?? "Cliente"} — ${s.sedes?.nombre ?? "Sin sede"} · ${String(s.descripcion ?? "").slice(0, 40)}`,
  }));
}

export const tituloChecklist = (cliente: string) => `Check list · ${cliente}`;

export async function personalValido(supabase: Supabase, ids: string[]): Promise<boolean> {
  if (!ids.length) return true;
  const { data, error } = await supabase.from("perfiles").select("id").in("id", ids).neq("rol", "cliente");
  if (error) {
    console.error("[agenda/personal]", error.message);
    return false;
  }
  return (data ?? []).length === ids.length;
}
