import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireSesion } from "@/lib/auth";
import { ContentHeader } from "@/components/layout/content-header";
import { AvisoError } from "@/components/layout/aviso-error";
import { BotonEliminarArea } from "@/components/layout/boton-eliminar-area";
import { SelectorVinculo } from "@/components/layout/selector-vinculo";
import { candidatosVinculo } from "@/lib/vinculos";
import { agregarArea, asociarSolicitudEvaluacion, eliminarArea, guardarEvaluacion } from "../acciones";

const campo = "border rounded px-3 py-2 bg-card";

async function Checklist({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase, esEmpleado } = await requireSesion();

  const { data: ev } = await supabase
    .from("evaluaciones")
    .select("*, perfiles(nombre), clientes(nombre), sedes(nombre)")
    .eq("id", Number(id))
    .single();
  if (!ev) notFound();

  const soloLectura = ev.completada || !esEmpleado;

  const [{ data: areas }, { data: tipos }, { data: items }, { data: respuestas }, solicitudes] =
    await Promise.all([
      ev.sede_id
        ? supabase.from("areas").select("id, nombre, tipo_area_id").eq("sede_id", ev.sede_id).order("id")
        : Promise.resolve({ data: [] as any[] }),
      supabase.from("tipos_area").select("id, nombre").order("id"),
      supabase.from("checklist_items").select("id, tipo_area_id, descripcion").order("orden"),
      supabase
        .from("evaluacion_respuestas")
        .select("area_id, item_id, ok, observaciones")
        .eq("evaluacion_id", ev.id),
      esEmpleado ? candidatosVinculo(supabase, "solicitudes", ev.cliente_id) : Promise.resolve([]),
    ]);

  const resp = new Map(
    (respuestas ?? []).map((r: any) => [`${r.area_id}_${r.item_id}`, r]),
  );

  return (
    <>
      <ContentHeader
        titulo="Check list inspección de control de plagas"
        subtitulo={`${ev.clientes?.nombre} — ${ev.sedes?.nombre ?? "Sin sede"}${ev.completada ? " · Completada" : ""}`}
        migas={[
          { texto: "Evaluaciones", href: "/evaluaciones" },
          ...(ev.solicitud_id ? [{ texto: `Solicitud #${ev.solicitud_id}`, href: `/solicitudes/${ev.solicitud_id}` }] : []),
          { texto: `Evaluación #${ev.id}` },
        ]}
      />

      <AvisoError mensaje={error} />

      {esEmpleado ? (
        <form action={asociarSolicitudEvaluacion} className="flex flex-wrap items-end gap-2 rounded bg-card p-3 text-sm shadow-card">
          <input type="hidden" name="evaluacion_id" value={ev.id} />
          <label className="flex min-w-60 flex-1 flex-col gap-1">
            Asociar a solicitud (opcional; del mismo cliente)
            <SelectorVinculo nombre="solicitud_id" opciones={solicitudes} valor={ev.solicitud_id} className={campo} />
          </label>
          <button className="cursor-pointer rounded border bg-card px-3 py-2 hover:bg-accent">Guardar asociación</button>
        </form>
      ) : (
        ev.solicitud_id && (
          <p className="rounded bg-card p-3 text-sm shadow-card">
            Solicitud asociada:{" "}
            <a href={`/solicitudes/${ev.solicitud_id}`} className="text-primary hover:underline">
              #{ev.solicitud_id}
            </a>
          </p>
        )
      )}

      {/* Agregar áreas de la sede (Cocina, Comedor...) */}
      {!soloLectura && ev.sede_id && (
        <form action={agregarArea} className="rounded bg-card shadow-card p-3 flex flex-wrap gap-2 items-end text-sm">
          <input type="hidden" name="evaluacion_id" value={ev.id} />
          <label className="flex flex-col gap-1">
            Tipo de área
            <select name="tipo_area_id" className={campo}>
              {tipos?.map((t: any) => (
                <option key={t.id} value={t.id}>{t.nombre}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 flex-1 min-w-40">
            Nombre del área
            <input name="nombre" required className={campo} placeholder="Ej: Cocina principal" />
          </label>
          <button className="rounded border bg-card px-3 py-2 hover:bg-accent">+ Agregar área</button>
        </form>
      )}

      {!areas?.length ? (
        <p className="rounded border border-warning bg-warning/10 p-3 text-sm">
          {ev.sede_id
            ? "Esta sede no tiene áreas registradas. Agrégalas arriba para ver su checklist."
            : "Esta evaluación no tiene sede: no hay áreas que evaluar."}
        </p>
      ) : (
        <form action={guardarEvaluacion} className="flex flex-col gap-6">
          <input type="hidden" name="evaluacion_id" value={ev.id} />

          <fieldset disabled={soloLectura} className="grid sm:grid-cols-3 gap-3 text-sm">
            <label className="flex flex-col gap-1">
              Team líder
              <input value={ev.perfiles?.nombre ?? ""} readOnly className={`${campo} bg-muted`} />
            </label>
            <label className="flex flex-col gap-1">
              Fecha
              <input type="date" name="fecha" defaultValue={ev.fecha ?? ""} className={campo} />
            </label>
            <label className="flex flex-col gap-1">
              Hora
              <input type="time" name="hora" defaultValue={ev.hora?.slice(0, 5) ?? ""} className={campo} />
            </label>
          </fieldset>

          <fieldset disabled={soloLectura} className="flex flex-col gap-6">
            {areas.map((a: any) => (
              <section key={a.id} className="overflow-hidden rounded bg-card shadow-card">
                <div className="flex items-center justify-between gap-2 bg-muted px-3 py-2">
                  <h2 className="font-semibold">{a.nombre}</h2>
                  {!soloLectura && <BotonEliminarArea accion={eliminarArea} areaId={a.id} nombre={a.nombre} />}
                </div>
                <div className="divide-y">
                  {items
                    ?.filter((i: any) => i.tipo_area_id === a.tipo_area_id)
                    .map((i: any) => {
                      const k = `${a.id}_${i.id}`;
                      const r: any = resp.get(k);
                      const valor = r ? (r.ok === true ? "ok" : r.ok === false ? "no" : "na") : "";
                      return (
                        <div key={k} className="grid sm:grid-cols-[1fr_auto_1fr] gap-2 px-3 py-2 items-center text-sm">
                          <span>{i.descripcion}</span>
                          <div className="flex gap-3">
                            {[
                              ["ok", "Ok"],
                              ["no", "No"],
                              ["na", "N/A"],
                            ].map(([v, t]) => (
                              <label key={v} className="flex items-center gap-1">
                                <input type="radio" name={`r_${k}`} value={v} defaultChecked={valor === v} />
                                {t}
                              </label>
                            ))}
                          </div>
                          <input
                            name={`o_${k}`}
                            defaultValue={r?.observaciones ?? ""}
                            placeholder="Observaciones"
                            className={campo}
                          />
                        </div>
                      );
                    })}
                </div>
              </section>
            ))}

            <label className="flex flex-col gap-1 text-sm">
              Observaciones generales
              <textarea
                name="observaciones_generales"
                rows={3}
                defaultValue={ev.observaciones_generales ?? ""}
                className={campo}
              />
            </label>

            {!soloLectura && (
              <div className="flex gap-3">
                <button className="rounded border bg-card px-4 py-2 hover:bg-accent">Guardar avance</button>
                <button
                  name="finalizar"
                  value="1"
                  className="bg-primary text-primary-foreground rounded px-4 py-2"
                >
                  Finalizar evaluación
                </button>
              </div>
            )}
          </fieldset>
        </form>
      )}
    </>
  );
}

export default function EvaluacionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando checklist...</p>}>
      <Checklist params={params} searchParams={searchParams} />
    </Suspense>
  );
}
