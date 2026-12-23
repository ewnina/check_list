import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { uno, type Params } from "@/lib/listas";
import { cargarOpcionesSedes } from "@/lib/checklist-datos";
import { leerValores, valoresDeRegla, type ValoresForm } from "@/lib/agenda/formulario";
import { cargarSolicitudesAgenda, reglaGuardada } from "@/lib/agenda/servidor";
import { FormularioAgenda } from "@/components/agenda/formulario-agenda";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { eliminarAgenda } from "../../../acciones";

const hora = (h: string | null) => (h ? h.slice(0, 5) : "");

async function Contenido({
  params,
  searchParams,
}: {
  params: Promise<{ tipo: string; id: string }>;
  searchParams: Promise<Params>;
}) {
  const { tipo, id: idTexto } = await params;
  const sp = await searchParams;
  const id = Number(idTexto);
  if ((tipo !== "visita" && tipo !== "actividad") || !Number.isInteger(id) || id <= 0) notFound();
  const { supabase } = await requireRol("admin", "supervisor");

  const q = new URLSearchParams();
  for (const [clave, valor] of Object.entries(sp)) {
    for (const x of Array.isArray(valor) ? valor : valor === undefined ? [] : [valor]) q.append(clave, x);
  }
  const volvioConDatos = q.has("fecha");

  let valores: ValoresForm;
  let repetida = false;
  let servicioTexto: string | undefined;
  let fechaVolver = "";

  if (tipo === "visita") {
    const { data: vis } = await supabase
      .from("servicio_visitas")
      .select("id, fecha, hora_inicio, hora_fin, equipo, estado, servicio_id, programacion_id, servicios(sedes(nombre), clientes(nombre)), programaciones(regla, vigente_hasta)")
      .eq("id", id)
      .maybeSingle();
    if (!vis) notFound();
    const s: any = vis.servicios;
    servicioTexto = `#${vis.servicio_id} · ${s?.clientes?.nombre ?? "Cliente"} — ${s?.sedes?.nombre ?? "Sin sede"}`;
    const prog: any = vis.programaciones;
    repetida = !!vis.programacion_id;
    fechaVolver = vis.fecha;
    valores = volvioConDatos
      ? leerValores(q)
      : {
          tipo: "visita",
          servicioId: vis.servicio_id,
          contratoId: null,
          sedeId: null,
          clienteId: null,
          sedeIds: [],
          solicitudId: null,
          titulo: "",
          fecha: vis.fecha,
          turnoPred: "personalizado",
          horaInicio: hora(vis.hora_inicio),
          horaFin: hora(vis.hora_fin),
          equipo: vis.equipo,
          estado: vis.estado,
          notas: "",
          personal: [],
          ...valoresDeRegla(prog ? reglaGuardada(prog.regla) : null),
          hasta: prog?.vigente_hasta ?? "",
        };
    valores.tipo = "visita";
    valores.servicioId = vis.servicio_id;
  } else {
    const { data: act } = await supabase
      .from("actividades")
      .select("id, titulo, tipo, fecha, hora_inicio, hora_fin, equipo, estado, notas, serie_id, regla_recurrencia, cliente_id, solicitud_id, actividad_personal(perfil_id), actividad_sedes(sede_id)")
      .eq("id", id)
      .maybeSingle();
    if (!act) notFound();
    repetida = !!act.serie_id;
    fechaVolver = act.fecha;
    valores = volvioConDatos
      ? leerValores(q)
      : {
          tipo: act.tipo,
          servicioId: null,
          contratoId: null,
          sedeId: null,
          clienteId: act.cliente_id ?? null,
          sedeIds: ((act.actividad_sedes ?? []) as any[]).map((s) => s.sede_id as number),
          solicitudId: act.solicitud_id ?? null,
          titulo: act.titulo,
          fecha: act.fecha,
          turnoPred: "personalizado",
          horaInicio: hora(act.hora_inicio),
          horaFin: hora(act.hora_fin),
          equipo: act.equipo,
          estado: act.estado,
          notas: act.notas ?? "",
          personal: ((act.actividad_personal ?? []) as any[]).map((p) => p.perfil_id),
          ...valoresDeRegla(reglaGuardada(act.regla_recurrencia)),
          hasta: "",
        };
    if (valores.tipo === "visita") valores.tipo = "otro";
  }

  const [{ data: perfiles }, sedesCatalogo, solicitudes] = await Promise.all([
    supabase.from("perfiles").select("id, nombre, rol").neq("rol", "cliente").order("nombre"),
    cargarOpcionesSedes(supabase),
    cargarSolicitudesAgenda(supabase, valores.solicitudId),
  ]);

  const [a, m] = fechaVolver.split("-");
  const volver = `/agenda?y=${Number(a)}&m=${Number(m)}&d=${fechaVolver}`;

  return (
    <>
      <ContentHeader
        titulo={tipo === "visita" ? "Editar visita" : "Editar actividad"}
        subtitulo={repetida ? "Forma parte de una repetición: elige el alcance al guardar." : undefined}
        migas={[{ texto: "Agenda", href: "/agenda" }, { texto: "Editar" }]}
      />
      <AvisoError mensaje={uno(sp.error)} />

      <FormularioAgenda
        modo="editar"
        valores={valores}
        servicios={[]}
        contratos={[]}
        sedesContrato={[]}
        sedesCatalogo={sedesCatalogo}
        solicitudes={solicitudes}
        perfiles={(perfiles ?? []) as any[]}
        cancelarHref={volver}
        edicion={{ origen: tipo, id, repetida, servicioTexto }}
      />

      <div id="eliminar">
        <Card titulo="Eliminar">
          <form action={eliminarAgenda} className="flex flex-col gap-3 text-sm">
            <input type="hidden" name="origen" value={tipo} />
            <input type="hidden" name="id" value={id} />
            <p className="text-muted-foreground">
              {tipo === "visita"
                ? "Solo se eliminan visitas que no se hayan realizado ni tengan hallazgos o productos registrados; en ese caso, cancélala."
                : "Esta acción no se puede deshacer."}
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                name="alcance"
                value="solo"
                className="cursor-pointer rounded border border-danger bg-card px-4 py-2 text-danger hover:bg-danger/10"
              >
                {repetida ? "Eliminar solo este día" : "Eliminar"}
              </button>
              {repetida && (
                <button
                  name="alcance"
                  value="toda"
                  className="cursor-pointer rounded bg-danger px-4 py-2 text-danger-foreground hover:opacity-90"
                >
                  Eliminar toda la programación
                </button>
              )}
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}

export default function EditarAgendaPage({
  params,
  searchParams,
}: {
  params: Promise<{ tipo: string; id: string }>;
  searchParams: Promise<Params>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido params={params} searchParams={searchParams} />
    </Suspense>
  );
}
