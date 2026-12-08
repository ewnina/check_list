import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getSesion } from "@/lib/fumi";
import { agregarArea, guardarEvaluacion } from "@/app/solicitudes/acciones";

const campo = "border rounded px-3 py-2 bg-background";

async function Checklist({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, esEmpleado } = await getSesion();

  const { data: ev } = await supabase
    .from("evaluaciones")
    .select("*, perfiles(nombre), solicitudes(id, sede_id, clientes(nombre), sedes(nombre))")
    .eq("id", Number(id))
    .single();
  if (!ev) notFound();

  const sol = ev.solicitudes;
  const soloLectura = ev.completada || !esEmpleado;

  const [{ data: areas }, { data: tipos }, { data: items }, { data: respuestas }] =
    await Promise.all([
      supabase
        .from("areas")
        .select("id, nombre, tipo_area_id")
        .eq("sede_id", sol.sede_id)
        .order("id"),
      supabase.from("tipos_area").select("id, nombre").order("id"),
      supabase.from("checklist_items").select("id, tipo_area_id, descripcion").order("orden"),
      supabase
        .from("evaluacion_respuestas")
        .select("area_id, item_id, ok, observaciones")
        .eq("evaluacion_id", ev.id),
    ]);

  const resp = new Map(
    (respuestas ?? []).map((r: any) => [`${r.area_id}_${r.item_id}`, r]),
  );

  return (
    <>
      <Link href={`/solicitudes/${sol.id}`} className="text-sm hover:underline">
        ← Volver a la solicitud #{sol.id}
      </Link>

      <div>
        <h1 className="text-2xl font-bold">Check list inspección de control de plagas</h1>
        <p className="text-muted-foreground">
          {sol.clientes?.nombre} — {sol.sedes?.nombre}
          {ev.completada && " · ✅ Completada"}
        </p>
      </div>

      {/* Agregar áreas de la sede (Cocina, Comedor...) */}
      {!soloLectura && (
        <form action={agregarArea} className="border rounded p-3 flex flex-wrap gap-2 items-end text-sm">
          <input type="hidden" name="evaluacion_id" value={ev.id} />
          <input type="hidden" name="sede_id" value={sol.sede_id} />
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
          <button className="border rounded px-3 py-2 hover:bg-accent">+ Agregar área</button>
        </form>
      )}

      {!areas?.length ? (
        <p className="text-sm bg-yellow-50 border border-yellow-200 rounded p-3">
          Esta sede no tiene áreas registradas. Agrégalas arriba para ver su checklist.
        </p>
      ) : (
        <form action={guardarEvaluacion} className="flex flex-col gap-6">
          <input type="hidden" name="evaluacion_id" value={ev.id} />
          <input type="hidden" name="solicitud_id" value={sol.id} />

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
              <section key={a.id} className="border rounded overflow-hidden">
                <h2 className="bg-muted px-3 py-2 font-semibold">{a.nombre}</h2>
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
                <button className="border rounded px-4 py-2 hover:bg-accent">Guardar avance</button>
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

export default function EvaluacionPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando checklist...</p>}>
      <Checklist params={params} />
    </Suspense>
  );
}
