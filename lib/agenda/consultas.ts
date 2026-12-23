import type { requireSesion } from "@/lib/auth";
import type { Equipo, EstadoAgenda, EventoAgenda, TipoEvento, Turno } from "./tipos";

type Supabase = Awaited<ReturnType<typeof requireSesion>>["supabase"];

export type FiltrosAgenda = { tipo: string; equipo: string; cliente: number | null };

const SELECT_VISITA_EMPLEADO =
  "id, fecha, hora_inicio, hora_fin, turno, equipo, estado, servicio_id, servicios!inner(id, cliente_id, sedes(nombre), clientes(nombre), servicio_personal(perfil_id, perfiles(nombre)))";
// El cliente nunca recibe equipo ni personal.
const SELECT_VISITA_CLIENTE =
  "id, fecha, hora_inicio, hora_fin, turno, estado, servicio_id, servicios!inner(id, cliente_id, sedes(nombre), clientes(nombre))";

function ordenar(a: EventoAgenda, b: EventoAgenda) {
  if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
  if (a.horaInicio !== b.horaInicio) {
    if (!a.horaInicio) return 1;
    if (!b.horaInicio) return -1;
    return a.horaInicio.localeCompare(b.horaInicio);
  }
  return a.titulo.localeCompare(b.titulo);
}

/** Visitas de servicio y (solo empleados) actividades internas entre dos fechas inclusive. */
export async function cargarEventos(
  supabase: Supabase,
  desde: string,
  hasta: string,
  opciones: { esEmpleado: boolean; perfilId: string },
): Promise<EventoAgenda[]> {
  const { esEmpleado, perfilId } = opciones;

  const [visitas, actividades] = await Promise.all([
    supabase
      .from("servicio_visitas")
      .select(esEmpleado ? SELECT_VISITA_EMPLEADO : SELECT_VISITA_CLIENTE)
      .gte("fecha", desde)
      .lte("fecha", hasta)
      .limit(2000),
    esEmpleado
      ? supabase
          .from("actividades")
          .select("id, titulo, tipo, fecha, hora_inicio, hora_fin, equipo, estado, notas, cliente_id, solicitud_id, actividad_personal(perfil_id, perfiles(nombre)), actividad_sedes(sede_id, sedes(nombre))")
          .gte("fecha", desde)
          .lte("fecha", hasta)
          .limit(2000)
      : Promise.resolve({ data: [] as any[], error: null }),
  ]);

  if (visitas.error) {
    console.error("[agenda/visitas]", visitas.error.message);
    throw new Error("No se pudo cargar la agenda.");
  }
  if (actividades.error) {
    console.error("[agenda/actividades]", actividades.error.message);
    throw new Error("No se pudo cargar la agenda.");
  }

  const eventos: EventoAgenda[] = [];

  for (const v of (visitas.data ?? []) as any[]) {
    const servicio = v.servicios;
    const solicitud = servicio;
    const personal = esEmpleado ? ((servicio?.servicio_personal ?? []) as any[]) : [];
    eventos.push({
      clave: `v${v.id}`,
      origen: "visita",
      id: v.id,
      tipo: "visita",
      titulo: solicitud?.clientes?.nombre ?? "Servicio",
      subtitulo: servicio?.sedes?.nombre ?? null,
      fecha: v.fecha,
      horaInicio: v.hora_inicio,
      horaFin: v.hora_fin,
      equipo: esEmpleado ? (v.equipo as Equipo) : null,
      estado: v.estado as EstadoAgenda,
      turno: v.turno as Turno,
      personal: [...new Set(personal.map((p) => p.perfiles?.nombre).filter(Boolean))] as string[],
      mio: personal.some((p) => p.perfil_id === perfilId),
      servicioId: v.servicio_id,
      clienteId: solicitud?.cliente_id ?? null,
      notas: null,
      sedeIds: [],
      solicitudId: null,
    });
  }

  for (const a of (actividades.data ?? []) as any[]) {
    const personal = (a.actividad_personal ?? []) as any[];
    const sedes = ((a.actividad_sedes ?? []) as any[]).map((s) => ({ id: s.sede_id as number, nombre: (s.sedes?.nombre ?? "—") as string }));
    const resumen = sedes.length > 2 ? `${sedes.slice(0, 2).map((s) => s.nombre).join(", ")} +${sedes.length - 2} más` : sedes.map((s) => s.nombre).join(", ");
    eventos.push({
      clave: `a${a.id}`,
      origen: "actividad",
      id: a.id,
      tipo: a.tipo as TipoEvento,
      titulo: a.titulo,
      subtitulo: a.tipo === "checklist" || a.tipo === "solicitud" ? resumen || null : null,
      fecha: a.fecha,
      horaInicio: a.hora_inicio,
      horaFin: a.hora_fin,
      equipo: a.equipo as Equipo,
      estado: a.estado as EstadoAgenda,
      turno: null,
      personal: personal.map((p) => p.perfiles?.nombre).filter(Boolean),
      mio: personal.some((p) => p.perfil_id === perfilId),
      servicioId: null,
      clienteId: a.cliente_id ?? null,
      notas: a.notas,
      sedeIds: sedes.map((s) => s.id),
      solicitudId: a.solicitud_id ?? null,
    });
  }

  return eventos.sort(ordenar);
}

export function filtrarEventos(eventos: EventoAgenda[], f: FiltrosAgenda) {
  return eventos.filter((e) => {
    if (f.tipo && e.tipo !== f.tipo) return false;
    if (f.equipo && e.equipo !== f.equipo) return false;
    if (f.cliente && e.clienteId !== f.cliente) return false;
    return true;
  });
}
