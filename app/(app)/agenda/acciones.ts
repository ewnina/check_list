"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { fallo, idDe, rechazar, requireRol, type Rol } from "@/lib/auth";
import { advertenciasDe } from "@/lib/agenda/advertencias";
import { detectarConflicto, type EventoConflicto } from "@/lib/agenda/conflictos";
import { esFechaValida, partes, sumarDias } from "@/lib/agenda/fechas";
import { horasDe, horizonte, leerValores, reglaDe, validarValores, type ValoresForm } from "@/lib/agenda/formulario";
import { generarOcurrencias } from "@/lib/agenda/recurrencia";
import {
  cargarExistentes,
  hoyISO,
  insertarVisitas,
  mensajeConflictoDb,
  personalValido,
  planificarVisitas,
  reglaGuardada,
  resolverServiciosContrato,
  tituloChecklist,
  validarSedesCliente,
  volverAlFormulario,
  type Programacion,
} from "@/lib/agenda/servidor";
import type { Equipo, EstadoAgenda, ReglaRecurrencia } from "@/lib/agenda/tipos";

const GESTORES: Rol[] = ["admin", "supervisor"];
const ESTADOS: EstadoAgenda[] = ["programada", "realizada", "reprogramada", "cancelada"];
const PROGRAMACIONES = "/agenda/programaciones";

type Supabase = Awaited<ReturnType<typeof requireRol>>["supabase"];

function irAlMes(fecha: string, avisos: string[] = []): never {
  const [a, m] = partes(fecha);
  const q = new URLSearchParams({ y: String(a), m: String(m), d: fecha });
  if (avisos.length) q.set("aviso", avisos.join(" "));
  revalidatePath("/agenda");
  redirect(`/agenda?${q}`);
}

function origenDe(formData: FormData): "visita" | "actividad" {
  const o = String(formData.get("origen"));
  if (o !== "visita" && o !== "actividad") throw new Error("Datos inválidos");
  return o;
}

async function servicioProgramable(supabase: Supabase, id: number) {
  const { data } = await supabase.from("servicios").select("id, estado").eq("id", id).maybeSingle();
  return !!data && ["programado", "en_curso"].includes(data.estado);
}

type Destino = { titulo: string; clienteId: number | null; solicitudId: number | null; sedeIds: number[]; notas: string };

/** Título, cliente, sedes y notas por defecto de una actividad según su tipo (check list o solicitud de servicio). */
async function destinoActividad(supabase: Supabase, v: ValoresForm, volver: (m: string) => never): Promise<Destino> {
  const nada: Destino = { titulo: v.titulo, clienteId: null, solicitudId: null, sedeIds: [], notas: "" };

  if (v.tipo === "checklist") {
    const r = await validarSedesCliente(supabase, v.clienteId as number, v.sedeIds);
    if ("error" in r) volver(r.error);
    return { ...nada, titulo: tituloChecklist(r.cliente), clienteId: v.clienteId, sedeIds: v.sedeIds };
  }

  if (v.tipo === "solicitud") {
    const { data: s } = await supabase
      .from("solicitudes")
      .select("id, cliente_id, sede_id, descripcion, clientes(nombre)")
      .eq("id", v.solicitudId as number)
      .maybeSingle();
    if (!s) volver("La solicitud no existe.");
    return {
      titulo: `Solicitud #${s.id} · ${(s.clientes as any)?.nombre ?? "Cliente"}`,
      clienteId: s.cliente_id,
      solicitudId: s.id,
      sedeIds: s.sede_id ? [s.sede_id] : [],
      notas: String(s.descripcion ?? "").slice(0, 2000),
    };
  }

  return nada;
}

async function reemplazarSedes(supabase: Supabase, actividadIds: number[], sedeIds: number[]) {
  if (!actividadIds.length) return;
  const { error } = await supabase.from("actividad_sedes").delete().in("actividad_id", actividadIds);
  if (error) fallo("agenda/sedes/borrar", error);
  const filas = actividadIds.flatMap((actividad_id) => sedeIds.map((sede_id) => ({ actividad_id, sede_id })));
  if (filas.length) {
    const { error: e2 } = await supabase.from("actividad_sedes").insert(filas);
    if (e2) fallo("agenda/sedes/insertar", e2);
  }
}

async function reemplazarPersonal(supabase: Supabase, actividadIds: number[], perfiles: string[]) {
  if (!actividadIds.length) return;
  const { error } = await supabase.from("actividad_personal").delete().in("actividad_id", actividadIds);
  if (error) fallo("agenda/personal/borrar", error);
  const filas = actividadIds.flatMap((actividad_id) => perfiles.map((perfil_id) => ({ actividad_id, perfil_id })));
  if (filas.length) {
    const { error: e2 } = await supabase.from("actividad_personal").insert(filas);
    if (e2) fallo("agenda/personal/insertar", e2);
  }
}

const mismaRegla = (a: ReglaRecurrencia | null, b: ReglaRecurrencia | null) => JSON.stringify(a) === JSON.stringify(b);

// ---------- Crear ----------
export async function crearAgenda(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const volver: (mensaje: string) => never = (mensaje) => volverAlFormulario("/agenda/nueva", formData, mensaje);

  const v = leerValores(formData);
  const invalido = validarValores(v);
  if (invalido) volver(invalido);
  const horas = horasDe(v);

  let contrato: { id: number; sede_id: number | null; vigente_desde: string; vigente_hasta: string | null; activo: boolean } | null = null;
  if (v.tipo === "visita") {
    if (v.contratoId) {
      const { data } = await supabase
        .from("contratos")
        .select("id, sede_id, vigente_desde, vigente_hasta, activo")
        .eq("id", v.contratoId)
        .maybeSingle();
      if (!data || !data.activo) volver("El contrato no existe o no está activo.");
      if (!data.sede_id && !v.sedeId) volver("Elige la sede: el contrato cubre todas las sedes.");
      if (v.fecha < data.vigente_desde) volver("La fecha queda antes del inicio de la vigencia del contrato.");
      contrato = data;
    } else if (!v.servicioId || !(await servicioProgramable(supabase, v.servicioId))) {
      volver("El servicio no existe o ya está terminado.");
    }
  } else if (!(await personalValido(supabase, v.personal))) {
    volver("Alguna de las personas elegidas no es válida.");
  }

  const destino = await destinoActividad(supabase, v, volver);
  const titulo = destino.titulo;

  let limite = horizonte(v.fecha, v.hasta);
  if (contrato?.vigente_hasta && contrato.vigente_hasta < limite) limite = contrato.vigente_hasta;
  let regla: ReglaRecurrencia | null = null;
  let fechas = [v.fecha];
  const r = reglaDe(v);
  if (r) {
    if ("error" in r) volver(r.error);
    regla = r.regla;
    fechas = generarOcurrencias(regla, v.fecha, limite);
    if (!fechas.length) volver("La regla de repetición no genera ninguna fecha en ese período.");
  }

  const existentes = await cargarExistentes(supabase, fechas[0], fechas[fechas.length - 1]);
  const nuevos: EventoConflicto[] = fechas.map((fecha, i) => ({
    id: `n${i}`,
    fecha,
    horaInicio: horas.inicio,
    horaFin: horas.fin,
    equipo: v.equipo,
    esReunion: v.tipo === "reunion",
    estado: regla ? "programada" : v.estado,
    etiqueta: titulo || "esta visita",
  }));
  const choque = detectarConflicto(nuevos, existentes);
  if (!choque.ok) volver(choque.mensaje);

  if (v.tipo === "visita") {
    let servicioDe = (_fecha: string) => v.servicioId as number;
    if (contrato) {
      const r = await resolverServiciosContrato(supabase, contrato.id, v.sedeId, fechas);
      if ("error" in r) volver(r.error);
      servicioDe = (fecha) => r.servicios.get(fecha.slice(0, 7)) as number;
    }
    if (!regla) {
      const { error } = await supabase.from("servicio_visitas").insert({
        servicio_id: servicioDe(v.fecha),
        fecha: v.fecha,
        turno: horas.turno,
        hora_inicio: horas.inicio,
        hora_fin: horas.fin,
        equipo: v.equipo,
        estado: v.estado,
      });
      if (error) {
        const conflicto = mensajeConflictoDb(error);
        if (conflicto) volver(conflicto);
        fallo("crearAgenda/visita", error);
      }
    } else {
      const { data: prog, error } = await supabase
        .from("programaciones")
        .insert({
          servicio_id: contrato ? null : v.servicioId,
          contrato_id: contrato?.id ?? null,
          sede_id: contrato ? (contrato.sede_id ?? v.sedeId) : null,
          regla,
          hora_inicio: horas.inicio,
          hora_fin: horas.fin,
          turno: horas.turno,
          equipo: v.equipo,
          vigente_desde: v.fecha,
          vigente_hasta: v.hasta || null,
          generada_hasta: limite,
        })
        .select("id")
        .single();
      if (error) fallo("crearAgenda/programacion", error);

      const mensaje = await insertarVisitas(
        supabase,
        fechas.map((fecha) => ({
          servicio_id: servicioDe(fecha),
          programacion_id: prog.id,
          fecha,
          turno: horas.turno,
          hora_inicio: horas.inicio,
          hora_fin: horas.fin,
          equipo: v.equipo,
          estado: "programada" as const,
        })),
      );
      if (mensaje) {
        await supabase.from("programaciones").delete().eq("id", prog.id);
        volver(mensaje);
      }
    }
  } else {
    const serie = regla ? crypto.randomUUID() : null;
    const { data: filas, error } = await supabase
      .from("actividades")
      .insert(
        fechas.map((fecha) => ({
          titulo,
          tipo: v.tipo,
          cliente_id: destino.clienteId,
          solicitud_id: destino.solicitudId,
          fecha,
          hora_inicio: horas.inicio,
          hora_fin: horas.fin,
          equipo: v.equipo,
          estado: regla ? "programada" : v.estado,
          notas: v.notas || destino.notas || null,
          serie_id: serie,
          regla_recurrencia: regla,
        })),
      )
      .select("id");
    if (error) {
      const conflicto = mensajeConflictoDb(error);
      if (conflicto) volver(conflicto);
      fallo("crearAgenda/actividad", error);
    }

    const ids = (filas ?? []).map((f) => f.id);
    if (v.personal.length && ids.length) {
      const { error: e2 } = await supabase
        .from("actividad_personal")
        .insert(ids.flatMap((actividad_id) => v.personal.map((perfil_id) => ({ actividad_id, perfil_id }))));
      if (e2) {
        await supabase.from("actividades").delete().in("id", ids);
        fallo("crearAgenda/personal", e2);
      }
    }
    if (destino.sedeIds.length && ids.length) {
      const { error: e3 } = await supabase
        .from("actividad_sedes")
        .insert(ids.flatMap((actividad_id) => destino.sedeIds.map((sede_id) => ({ actividad_id, sede_id }))));
      if (e3) {
        await supabase.from("actividades").delete().in("id", ids);
        fallo("crearAgenda/sedes", e3);
      }
    }
  }

  irAlMes(fechas[0], advertenciasDe(fechas, horas.fin));
}

// ---------- Editar (alcance: solo | futuras | todas) ----------
export async function editarAgenda(alcance: string, formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const origen = origenDe(formData);
  const id = idDe(formData, "id");
  if (!["solo", "futuras", "todas"].includes(alcance)) throw new Error("Datos inválidos");
  const volver: (mensaje: string) => never = (mensaje) => volverAlFormulario(`/agenda/${origen}/${id}/editar`, formData, mensaje);

  const v = leerValores(formData);
  if (origen === "visita") await editarVisita(supabase, v, id, alcance, volver);
  else await editarActividad(supabase, v, id, alcance, volver);
}

async function editarVisita(
  supabase: Supabase,
  v: ValoresForm,
  id: number,
  alcance: string,
  volver: (m: string) => never,
) {
  const { data: vis } = await supabase
    .from("servicio_visitas")
    .select("id, fecha, estado, servicio_id, programacion_id, servicios(estado)")
    .eq("id", id)
    .maybeSingle();
  if (!vis) rechazar("/agenda", "La visita no existe.");
  if ((vis.servicios as any)?.estado === "terminado") volver("El servicio ya está terminado: no se puede reprogramar.");

  v.tipo = "visita";
  v.servicioId = vis.servicio_id;
  v.contratoId = null;
  const invalido = validarValores(v);
  if (invalido) volver(invalido);
  const horas = horasDe(v);

  if (alcance === "solo" || !vis.programacion_id) {
    const existentes = await cargarExistentes(supabase, v.fecha, v.fecha, new Set([`v${id}`]));
    const choque = detectarConflicto(
      [{ id: `v${id}`, fecha: v.fecha, horaInicio: horas.inicio, horaFin: horas.fin, equipo: v.equipo, esReunion: false, estado: v.estado, etiqueta: "esta visita" }],
      existentes,
    );
    if (!choque.ok) volver(choque.mensaje);

    const { error } = await supabase
      .from("servicio_visitas")
      .update({ fecha: v.fecha, turno: horas.turno, hora_inicio: horas.inicio, hora_fin: horas.fin, equipo: v.equipo, estado: v.estado })
      .eq("id", id);
    if (error) {
      const conflicto = mensajeConflictoDb(error);
      if (conflicto) volver(conflicto);
      fallo("editarVisita", error);
    }
    irAlMes(v.fecha, advertenciasDe([v.fecha], horas.fin));
  }

  const { data: prog } = await supabase
    .from("programaciones")
    .select("id, servicio_id, contrato_id, sede_id, regla, hora_inicio, hora_fin, turno, equipo, vigente_desde, vigente_hasta, generada_hasta")
    .eq("id", vis.programacion_id)
    .single();
  if (!prog) volver("La programación ya no existe.");

  const hoy = hoyISO();
  const desde = alcance === "futuras" ? vis.fecha : hoy > prog.vigente_desde ? hoy : prog.vigente_desde;

  const { data: todas } = await supabase
    .from("servicio_visitas")
    .select("id, fecha, estado, hallazgos(id), aplicaciones(id)")
    .eq("programacion_id", prog.id)
    .gte("fecha", desde);
  const lista = (todas ?? []) as any[];
  const editables = lista.filter((x) => x.estado === "programada" && !x.hallazgos?.length && !x.aplicaciones?.length);
  const ids = editables.map((x) => x.id as number);
  const claves = new Set(ids.map((x) => `v${x}`));
  const ocupadas = new Set(lista.filter((x) => !ids.includes(x.id)).map((x) => x.fecha as string));

  const r = reglaDe(v);
  const reglaNueva = r && "regla" in r ? r.regla : reglaGuardada(prog.regla);
  if (!reglaNueva) volver(r && "error" in r ? r.error : "Elige cómo se repite la programación.");
  const hasta = v.hasta || null;
  const cambioRegla = !mismaRegla(reglaNueva, reglaGuardada(prog.regla)) || hasta !== prog.vigente_hasta;

  const nueva: Programacion = {
    ...prog,
    regla: reglaNueva,
    hora_inicio: horas.inicio,
    hora_fin: horas.fin,
    turno: horas.turno,
    equipo: v.equipo,
    vigente_hasta: hasta,
  };
  const limiteActual = prog.generada_hasta ?? sumarDias(hoy, 365);
  const limite = hasta && hasta < limiteActual ? hasta : limiteActual;

  if (!cambioRegla) {
    if (ids.length) {
      const existentes = await cargarExistentes(supabase, editables[0].fecha, editables[editables.length - 1].fecha, claves);
      const choque = detectarConflicto(
        editables.map((x) => ({ id: `v${x.id}`, fecha: x.fecha, horaInicio: horas.inicio, horaFin: horas.fin, equipo: v.equipo, esReunion: false, estado: "programada" as const, etiqueta: "esta programación" })),
        existentes,
      );
      if (!choque.ok) volver(choque.mensaje);
      const { error } = await supabase
        .from("servicio_visitas")
        .update({ hora_inicio: horas.inicio, hora_fin: horas.fin, turno: horas.turno, equipo: v.equipo })
        .in("id", ids);
      if (error) {
        const conflicto = mensajeConflictoDb(error);
        if (conflicto) volver(conflicto);
        fallo("editarVisita/futuras", error);
      }
    }
  } else {
    const plan = await planificarVisitas(supabase, nueva, reglaNueva, desde, limite, claves, ocupadas);
    if ("error" in plan) volver(plan.error);
    if (ids.length) {
      const { error } = await supabase.from("servicio_visitas").delete().in("id", ids);
      if (error) fallo("editarVisita/regenerar", error);
    }
    const mensaje = await insertarVisitas(supabase, plan.filas);
    if (mensaje) volver(mensaje);
  }

  const { error: eProg } = await supabase
    .from("programaciones")
    .update({ regla: reglaNueva, hora_inicio: horas.inicio, hora_fin: horas.fin, turno: horas.turno, equipo: v.equipo, vigente_hasta: hasta, generada_hasta: limite })
    .eq("id", prog.id);
  if (eProg) fallo("editarVisita/programacion", eProg);

  irAlMes(vis.fecha, advertenciasDe(generarOcurrencias(reglaNueva, desde, limite).slice(0, 400), horas.fin));
}

async function editarActividad(
  supabase: Supabase,
  v: ValoresForm,
  id: number,
  alcance: string,
  volver: (m: string) => never,
) {
  const { data: act } = await supabase.from("actividades").select("id, fecha, serie_id, regla_recurrencia").eq("id", id).maybeSingle();
  if (!act) rechazar("/agenda", "La actividad no existe.");
  if (v.tipo === "visita") volver("Una actividad no puede convertirse en visita de servicio.");
  const invalido = validarValores(v);
  if (invalido) volver(invalido);
  if (!(await personalValido(supabase, v.personal))) volver("Alguna de las personas elegidas no es válida.");
  const horas = horasDe(v);
  const esReunion = v.tipo === "reunion";

  const destino = await destinoActividad(supabase, v, volver);
  const titulo = destino.titulo;
  const sedesDelEvento = destino.sedeIds;

  const campos = {
    titulo,
    tipo: v.tipo,
    cliente_id: destino.clienteId,
    solicitud_id: destino.solicitudId,
    hora_inicio: horas.inicio,
    hora_fin: horas.fin,
    equipo: v.equipo,
    notas: v.notas || destino.notas || null,
  };

  if (alcance === "solo" || !act.serie_id) {
    const existentes = await cargarExistentes(supabase, v.fecha, v.fecha, new Set([`a${id}`]));
    const choque = detectarConflicto(
      [{ id: `a${id}`, fecha: v.fecha, horaInicio: horas.inicio, horaFin: horas.fin, equipo: v.equipo, esReunion, estado: v.estado, etiqueta: titulo }],
      existentes,
    );
    if (!choque.ok) volver(choque.mensaje);

    const { error } = await supabase.from("actividades").update({ ...campos, fecha: v.fecha, estado: v.estado }).eq("id", id);
    if (error) {
      const conflicto = mensajeConflictoDb(error);
      if (conflicto) volver(conflicto);
      fallo("editarActividad", error);
    }
    await reemplazarPersonal(supabase, [id], v.personal);
    await reemplazarSedes(supabase, [id], sedesDelEvento);
    irAlMes(v.fecha, advertenciasDe([v.fecha], horas.fin));
  }

  const hoy = hoyISO();
  const desde = alcance === "futuras" ? act.fecha : hoy;
  const { data: serie } = await supabase.from("actividades").select("id, fecha, estado").eq("serie_id", act.serie_id);
  const filas = (serie ?? []) as any[];
  const afectadas = filas.filter((x) => x.estado === "programada" && x.fecha >= desde);
  const ids = afectadas.map((x) => x.id as number);
  const claves = new Set(ids.map((x) => `a${x}`));
  const ocupadas = new Set(filas.filter((x) => x.fecha >= desde && !ids.includes(x.id)).map((x) => x.fecha as string));

  const r = reglaDe(v);
  if (!r) volver("Elige cómo se repite la serie, o usa «Solo esta» para cambiar un día.");
  if ("error" in r) volver(r.error);
  const guardada = reglaGuardada(act.regla_recurrencia);
  const cambioRegla = !mismaRegla(r.regla, guardada) || !!v.hasta;

  if (!cambioRegla) {
    if (ids.length) {
      const existentes = await cargarExistentes(supabase, afectadas[0].fecha, afectadas[afectadas.length - 1].fecha, claves);
      const choque = detectarConflicto(
        afectadas.map((x) => ({ id: `a${x.id}`, fecha: x.fecha, horaInicio: horas.inicio, horaFin: horas.fin, equipo: v.equipo, esReunion, estado: "programada" as const, etiqueta: titulo })),
        existentes,
      );
      if (!choque.ok) volver(choque.mensaje);
      const { error } = await supabase.from("actividades").update(campos).in("id", ids);
      if (error) {
        const conflicto = mensajeConflictoDb(error);
        if (conflicto) volver(conflicto);
        fallo("editarActividad/serie", error);
      }
      await reemplazarPersonal(supabase, ids, v.personal);
      await reemplazarSedes(supabase, ids, sedesDelEvento);
    }
  } else {
    const ultima = filas.map((x) => x.fecha as string).sort().pop() ?? sumarDias(hoy, 365);
    const limite = v.hasta || (ultima > hoy ? ultima : sumarDias(hoy, 365));
    const fechas = generarOcurrencias(r.regla, desde, limite).filter((f) => !ocupadas.has(f));
    if (!fechas.length) volver("La regla de repetición no genera ninguna fecha en ese período.");

    const existentes = await cargarExistentes(supabase, fechas[0], fechas[fechas.length - 1], claves);
    const choque = detectarConflicto(
      fechas.map((fecha, i) => ({ id: `n${i}`, fecha, horaInicio: horas.inicio, horaFin: horas.fin, equipo: v.equipo, esReunion, estado: "programada" as const, etiqueta: titulo })),
      existentes,
    );
    if (!choque.ok) volver(choque.mensaje);

    if (ids.length) {
      const { error } = await supabase.from("actividades").delete().in("id", ids);
      if (error) fallo("editarActividad/regenerar", error);
    }
    const { data: nuevas, error } = await supabase
      .from("actividades")
      .insert(fechas.map((fecha) => ({ ...campos, fecha, estado: "programada", serie_id: act.serie_id, regla_recurrencia: r.regla })))
      .select("id");
    if (error) {
      const conflicto = mensajeConflictoDb(error);
      if (conflicto) volver(conflicto);
      fallo("editarActividad/insertar", error);
    }
    await reemplazarPersonal(supabase, (nuevas ?? []).map((x) => x.id), v.personal);
    await reemplazarSedes(supabase, (nuevas ?? []).map((x) => x.id), sedesDelEvento);
    await supabase.from("actividades").update({ regla_recurrencia: r.regla }).eq("serie_id", act.serie_id);
  }

  irAlMes(act.fecha);
}

// ---------- Estado ----------
export async function cambiarEstadoAgenda(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const origen = origenDe(formData);
  const id = idDe(formData, "id");
  const estado = String(formData.get("estado")) as EstadoAgenda;
  if (!ESTADOS.includes(estado)) throw new Error("Datos inválidos");
  const dia = String(formData.get("d") ?? "");
  const volverA = /^\d{4}-\d{2}-\d{2}$/.test(dia) ? `/agenda?d=${dia}` : "/agenda";

  if (origen === "visita") {
    const { data: vis } = await supabase.from("servicio_visitas").select("id, servicio_id, servicios(estado)").eq("id", id).maybeSingle();
    if (!vis) rechazar(volverA, "La visita no existe.");
    if ((vis.servicios as any)?.estado === "terminado") rechazar(volverA, "El servicio ya está terminado.");
    const { error } = await supabase.from("servicio_visitas").update({ estado }).eq("id", id);
    if (error) {
      const conflicto = mensajeConflictoDb(error);
      if (conflicto) rechazar(volverA, conflicto);
      fallo("cambiarEstadoAgenda/visita", error);
    }
    revalidatePath(`/servicios/${vis.servicio_id}`);
  } else {
    const { error } = await supabase.from("actividades").update({ estado }).eq("id", id);
    if (error) {
      const conflicto = mensajeConflictoDb(error);
      if (conflicto) rechazar(volverA, conflicto);
      fallo("cambiarEstadoAgenda/actividad", error);
    }
  }
  revalidatePath("/agenda");
  redirect(volverA);
}

// ---------- Eliminar (alcance: solo | toda) ----------
export async function eliminarAgenda(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const origen = origenDe(formData);
  const id = idDe(formData, "id");
  const alcance = String(formData.get("alcance") ?? "solo");
  if (!["solo", "toda"].includes(alcance)) throw new Error("Datos inválidos");
  const ruta = `/agenda/${origen}/${id}/editar`;

  if (origen === "visita") {
    const { data: vis } = await supabase
      .from("servicio_visitas")
      .select("id, fecha, estado, programacion_id, hallazgos(id), aplicaciones(id)")
      .eq("id", id)
      .maybeSingle();
    if (!vis) rechazar("/agenda", "La visita no existe.");
    const conRegistros = (x: any) => x.estado === "realizada" || x.hallazgos?.length || x.aplicaciones?.length;
    const mensaje = "Esa visita ya se realizó o tiene registros (hallazgos o productos): cancélala en lugar de eliminarla.";

    if (alcance === "solo" || !vis.programacion_id) {
      if (conRegistros(vis)) rechazar(ruta, mensaje);
      const { error } = await supabase.from("servicio_visitas").delete().eq("id", id);
      if (error) fallo("eliminarAgenda/visita", error);
    } else {
      const { data: todas } = await supabase
        .from("servicio_visitas")
        .select("id, estado, hallazgos(id), aplicaciones(id)")
        .eq("programacion_id", vis.programacion_id);
      const borrables = ((todas ?? []) as any[]).filter((x) => !conRegistros(x)).map((x) => x.id as number);
      if (borrables.length) {
        const { error } = await supabase.from("servicio_visitas").delete().in("id", borrables);
        if (error) fallo("eliminarAgenda/programacion", error);
      }
      const quedan = (todas ?? []).length - borrables.length;
      if (quedan > 0) {
        await supabase.from("programaciones").update({ activa: false }).eq("id", vis.programacion_id);
      } else {
        await supabase.from("programaciones").delete().eq("id", vis.programacion_id);
      }
    }
    irAlMes(vis.fecha);
  }

  const { data: act } = await supabase.from("actividades").select("id, fecha, serie_id").eq("id", id).maybeSingle();
  if (!act) rechazar("/agenda", "La actividad no existe.");
  const consulta = supabase.from("actividades").delete();
  const { error } =
    alcance === "toda" && act.serie_id
      ? await consulta.eq("serie_id", act.serie_id).neq("estado", "realizada")
      : await consulta.eq("id", id);
  if (error) fallo("eliminarAgenda/actividad", error);
  irAlMes(act.fecha);
}

// ---------- Programaciones ----------
async function cargarProgramacion(supabase: Supabase, id: number) {
  const { data } = await supabase
    .from("programaciones")
    .select("id, servicio_id, contrato_id, sede_id, regla, hora_inicio, hora_fin, turno, equipo, vigente_desde, vigente_hasta, generada_hasta, activa, servicios(estado), contratos(activo)")
    .eq("id", id)
    .maybeSingle();
  if (!data) rechazar(PROGRAMACIONES, "La programación no existe.");
  return data as unknown as Programacion & {
    activa: boolean;
    servicios: { estado: string } | null;
    contratos: { activo: boolean } | null;
  };
}

async function fechasOcupadas(supabase: Supabase, programacionId: number, desde: string) {
  const { data } = await supabase.from("servicio_visitas").select("fecha").eq("programacion_id", programacionId).gte("fecha", desde);
  return new Set((data ?? []).map((x: any) => x.fecha as string));
}

export async function pausarProgramacion(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const prog = await cargarProgramacion(supabase, idDe(formData, "programacion_id"));

  const { error } = await supabase.from("programaciones").update({ activa: false }).eq("id", prog.id);
  if (error) fallo("pausarProgramacion", error);
  const { error: e2 } = await supabase
    .from("servicio_visitas")
    .update({ estado: "cancelada" })
    .eq("programacion_id", prog.id)
    .eq("estado", "programada")
    .gte("fecha", hoyISO());
  if (e2) fallo("pausarProgramacion/visitas", e2);

  revalidatePath(PROGRAMACIONES);
  revalidatePath("/agenda");
  redirect(PROGRAMACIONES);
}

async function generarHasta(supabase: Supabase, prog: Programacion, desde: string, limite: string) {
  const regla = reglaGuardada(prog.regla);
  if (!regla) rechazar(PROGRAMACIONES, "La regla de la programación no es válida.");
  const plan = await planificarVisitas(supabase, prog, regla, desde, limite, new Set(), await fechasOcupadas(supabase, prog.id, desde));
  if ("error" in plan) rechazar(PROGRAMACIONES, plan.error);
  const mensaje = await insertarVisitas(supabase, plan.filas);
  if (mensaje) rechazar(PROGRAMACIONES, mensaje);
  const { error } = await supabase.from("programaciones").update({ generada_hasta: limite }).eq("id", prog.id);
  if (error) fallo("generarHasta", error);
}

export async function extenderProgramacion(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const prog = await cargarProgramacion(supabase, idDe(formData, "programacion_id"));
  if (!prog.activa) rechazar(PROGRAMACIONES, "La programación está pausada: reactívala primero.");
  if ((prog.contrato_id ? !prog.contratos?.activo : !prog.servicios || !["programado", "en_curso"].includes(prog.servicios.estado))) {
    rechazar(PROGRAMACIONES, "El servicio ya está terminado: no se pueden generar más visitas.");
  }

  const hoy = hoyISO();
  const base = prog.generada_hasta && prog.generada_hasta > hoy ? prog.generada_hasta : hoy;
  const tope = sumarDias(base, 365);
  const limite = prog.vigente_hasta && prog.vigente_hasta < tope ? prog.vigente_hasta : tope;
  const desde = prog.generada_hasta ? sumarDias(prog.generada_hasta, 1) : prog.vigente_desde > hoy ? prog.vigente_desde : hoy;
  if (desde > limite) rechazar(PROGRAMACIONES, "La programación ya está generada hasta su fecha final.");

  await generarHasta(supabase, prog, desde, limite);
  revalidatePath(PROGRAMACIONES);
  revalidatePath("/agenda");
  redirect(PROGRAMACIONES);
}

export async function reactivarProgramacion(formData: FormData) {
  const { supabase } = await requireRol(...GESTORES);
  const prog = await cargarProgramacion(supabase, idDe(formData, "programacion_id"));
  if ((prog.contrato_id ? !prog.contratos?.activo : !prog.servicios || !["programado", "en_curso"].includes(prog.servicios.estado))) {
    rechazar(PROGRAMACIONES, "El servicio ya está terminado: no se puede reactivar.");
  }

  const hoy = hoyISO();
  const desde = prog.vigente_desde > hoy ? prog.vigente_desde : hoy;
  const tope = sumarDias(hoy, 365);
  const limite = prog.vigente_hasta && prog.vigente_hasta < tope ? prog.vigente_hasta : tope;

  const { error } = await supabase.from("programaciones").update({ activa: true }).eq("id", prog.id);
  if (error) fallo("reactivarProgramacion", error);

  // Las visitas que se cancelaron al pausar se vuelven a generar (salvo las que ya tienen registros).
  const { data: canceladas } = await supabase
    .from("servicio_visitas")
    .select("id, hallazgos(id), aplicaciones(id)")
    .eq("programacion_id", prog.id)
    .eq("estado", "cancelada")
    .gte("fecha", desde);
  const borrables = ((canceladas ?? []) as any[]).filter((x) => !x.hallazgos?.length && !x.aplicaciones?.length).map((x) => x.id as number);
  if (borrables.length) {
    const { error: eBorrar } = await supabase.from("servicio_visitas").delete().in("id", borrables);
    if (eBorrar) fallo("reactivarProgramacion/limpiar", eBorrar);
  }

  if (desde <= limite) await generarHasta(supabase, { ...prog, activa: true }, desde, limite);

  revalidatePath(PROGRAMACIONES);
  revalidatePath("/agenda");
  redirect(PROGRAMACIONES);
}

// ---------- Mover con arrastrar y soltar ----------
type ResultadoMover = { ok: true; avisos: string[] } | { ok: false; mensaje: string };

/** Cambia solo la fecha de una visita o actividad programada (arrastrar y soltar). Revisa conflictos como el formulario. */
export async function moverEventoAgenda(origen: string, id: number, fecha: string): Promise<ResultadoMover> {
  const { supabase } = await requireRol(...GESTORES);
  if ((origen !== "visita" && origen !== "actividad") || !Number.isInteger(id) || id <= 0 || !esFechaValida(fecha)) {
    return { ok: false, mensaje: "Datos inválidos." };
  }

  let actual: { fecha: string; estado: string; hora_inicio: string | null; hora_fin: string | null; equipo: Equipo; esReunion: boolean; etiqueta: string };
  let clave: string;

  if (origen === "visita") {
    clave = `v${id}`;
    const { data: v } = await supabase
      .from("servicio_visitas")
      .select("id, fecha, estado, hora_inicio, hora_fin, equipo, servicios(estado, periodo)")
      .eq("id", id)
      .maybeSingle();
    if (!v) return { ok: false, mensaje: "La visita no existe." };
    const servicio: any = v.servicios;
    if (servicio?.estado === "terminado") return { ok: false, mensaje: "El servicio ya está terminado: no se puede reprogramar." };
    if (servicio?.periodo && String(servicio.periodo).slice(0, 7) !== fecha.slice(0, 7)) {
      return { ok: false, mensaje: "Las visitas de un servicio de contrato solo se mueven dentro de su mes." };
    }
    actual = { ...v, equipo: v.equipo as Equipo, esReunion: false, etiqueta: "esta visita" };
  } else {
    clave = `a${id}`;
    const { data: a } = await supabase
      .from("actividades")
      .select("id, titulo, tipo, fecha, estado, hora_inicio, hora_fin, equipo")
      .eq("id", id)
      .maybeSingle();
    if (!a) return { ok: false, mensaje: "La actividad no existe." };
    actual = { ...a, equipo: a.equipo as Equipo, esReunion: a.tipo === "reunion", etiqueta: a.titulo };
  }

  if (actual.estado !== "programada") return { ok: false, mensaje: "Solo se pueden mover los eventos programados." };
  if (actual.fecha === fecha) return { ok: true, avisos: [] };

  const existentes = await cargarExistentes(supabase, fecha, fecha, new Set([clave]));
  const choque = detectarConflicto(
    [{ id: clave, fecha, horaInicio: actual.hora_inicio, horaFin: actual.hora_fin, equipo: actual.equipo, esReunion: actual.esReunion, estado: "programada", etiqueta: actual.etiqueta }],
    existentes,
  );
  if (!choque.ok) return { ok: false, mensaje: choque.mensaje };

  const { error } = await supabase
    .from(origen === "visita" ? "servicio_visitas" : "actividades")
    .update({ fecha })
    .eq("id", id);
  if (error) {
    const conflicto = mensajeConflictoDb(error);
    if (conflicto) return { ok: false, mensaje: conflicto };
    console.error("[agenda/mover]", error.message);
    return { ok: false, mensaje: "No se pudo mover el evento. Inténtalo de nuevo." };
  }

  revalidatePath("/agenda");
  return { ok: true, avisos: advertenciasDe([fecha], actual.hora_fin?.slice(0, 5) ?? null) };
}
