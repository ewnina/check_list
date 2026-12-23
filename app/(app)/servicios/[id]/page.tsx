/* eslint-disable @next/next/no-img-element */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FileText, Trash2 } from "lucide-react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import Link from "next/link";
import { mesAnio } from "@/lib/contratos";
import { estadoDocumentacion } from "@/lib/documentacion";
import { hoyISO } from "@/lib/agenda/servidor";
import { BadgeDocumentacion } from "@/components/layout/badge-documentacion";
import { ESTADOS_AGENDA } from "@/lib/agenda/constantes";
import type { EstadoAgenda } from "@/lib/agenda/tipos";
import { EstadoServicioBadge, fechaCorta } from "@/lib/fumi";
import { candidatosVinculo } from "@/lib/vinculos";
import { SelectorVinculo } from "@/components/layout/selector-vinculo";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { BotonVistaPrevia } from "@/components/layout/vista-previa";
import {
  agregarPersonal,
  agregarVisita,
  asociarServicio,
  cambiarEstadoServicio,
  eliminarAplicacion,
  eliminarHallazgo,
  eliminarVisita,
  guardarPlanHallazgo,
  guardarReceptor,
  marcarVisitaRealizada,
  quitarPersonal,
  registrarAplicacion,
  registrarHallazgo,
  registrarHallazgoDesdeInspeccion,
} from "../acciones";
import { PLAN_ESTADOS, textoPlan } from "@/lib/plan-accion";
import { Firma } from "./firma";
import { SubirFotos } from "./subir-fotos";

const campo = "border rounded px-3 py-2 bg-card w-full";
const botonPrim = "rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90";
const botonSec = "rounded border bg-card px-3 py-2 text-sm hover:bg-accent";
const TURNOS: Record<string, string> = { dia: "Día", noche: "Noche" };
const FUNCIONES: Record<string, string> = { supervisor: "Supervisor técnico", aplicador: "Técnico aplicador" };

function Borrar({ etiqueta }: { etiqueta: string }) {
  return (
    <button className="text-danger hover:underline" aria-label={etiqueta} title={etiqueta}>
      <Trash2 className="h-4 w-4" />
    </button>
  );
}

async function Detalle({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const servicioId = Number(id);
  if (!Number.isInteger(servicioId)) notFound();
  const { supabase, perfil } = await requireRol(...EMPLEADOS);
  const gestor = perfil.rol === "admin" || perfil.rol === "supervisor";

  const { data: s } = await supabase
    .from("servicios")
    .select("*, sedes(nombre), clientes(nombre), contratos(nombre), facturas(id, numero)")
    .eq("id", servicioId)
    .single();
  if (!s) notFound();

  const editable = s.estado !== "terminado";

  const [{ data: personal }, { data: visitas }, { data: areas }, { data: empleados }, { data: plagas }, { data: productos }] = await Promise.all([
    supabase.from("servicio_personal").select("perfil_id, funcion, perfiles(nombre)").eq("servicio_id", s.id),
    supabase
      .from("servicio_visitas")
      .select(
        "id, fecha, turno, aplicaciones(id, producto, ingrediente_activo, dosis, plaga_objetivo, metodo, areas(nombre)), hallazgos(id, hallazgo, recomendacion, receptor_nombre, inspeccion_item_id, plan_estado, plan_fecha, plan_responsable, plan_observaciones, areas(nombre), perfiles(nombre), hallazgo_fotos(id, storage_path))",
      )
      .eq("servicio_id", s.id)
      .order("fecha")
      .order("id"),
    supabase.from("areas").select("id, nombre").eq("sede_id", s.sede_id ?? -1).order("nombre"),
    supabase.from("perfiles").select("id, nombre, rol").neq("rol", "cliente").order("nombre"),
    supabase.from("plagas").select("nombre").eq("activa", true).order("nombre"),
    supabase.from("productos").select("nombre, ingrediente_activo").eq("activo", true).order("nombre"),
  ]);

  const rutas: string[] = [];
  for (const v of (visitas ?? []) as any[])
    for (const h of v.hallazgos ?? []) for (const f of h.hallazgo_fotos ?? []) rutas.push(f.storage_path);
  if (s.receptor_firma_url) rutas.push(s.receptor_firma_url);

  const urls = new Map<string, string>();
  if (rutas.length) {
    const { data: firmadas } = await supabase.storage.from("evidencias").createSignedUrls(rutas, 3600);
    for (const f of firmadas ?? []) if (f.path && f.signedUrl) urls.set(f.path, f.signedUrl);
  }

  const [solicitudes, facturas, inspecciones] = gestor
    ? await Promise.all([
        candidatosVinculo(supabase, "solicitudes", s.cliente_id),
        candidatosVinculo(supabase, "facturas", s.cliente_id),
        candidatosVinculo(supabase, "inspecciones", s.cliente_id),
      ])
    : [[], [], []];

  const inspeccionId: number | null = (s as any).inspeccion_id ?? null;
  const [{ data: inspeccion }, { data: seccionesInspeccion }] = inspeccionId
    ? await Promise.all([
        supabase.from("inspecciones").select("id, numero, estado").eq("id", inspeccionId).maybeSingle(),
        supabase
          .from("inspeccion_areas")
          .select("id, area_id, area_nombre, no_aplica, orden, inspeccion_items(id, item, resultado, observaciones, recomendaciones, orden)")
          .eq("inspeccion_id", inspeccionId)
          .order("orden"),
      ])
    : [{ data: null }, { data: null }];

  const puntosNo = ((seccionesInspeccion ?? []) as any[]).flatMap((sec) =>
    sec.no_aplica
      ? []
      : ((sec.inspeccion_items ?? []) as any[])
          .filter((i) => i.resultado === "no")
          .sort((a, b) => a.orden - b.orden)
          .map((i) => ({ ...i, seccion: sec.area_nombre as string, areaId: (sec.area_id ?? null) as number | null })),
  );
  const itemsConHallazgo = new Set<number>(
    ((visitas ?? []) as any[]).flatMap((v) => (v.hallazgos ?? []).map((h: any) => h.inspeccion_item_id).filter(Boolean)),
  );
  const visitasDelServicio = ((visitas ?? []) as any[]).map((v) => ({ id: v.id as number, etiqueta: `${fechaCorta(v.fecha)} · ${TURNOS[v.turno]}` }));

  const { data: autorizacion } =
    s.condicion === "sin_documento"
      ? await supabase
          .from("servicio_autorizaciones")
          .select("motivo, autorizado_at, perfiles(nombre)")
          .eq("servicio_id", s.id)
          .maybeSingle()
      : { data: null };
  const documentacion = estadoDocumentacion(
    { condicion: s.condicion, factura_id: s.factura_id, autorizado_at: autorizacion?.autorizado_at },
    hoyISO(),
  );

  return (
    <>
      <ContentHeader
        titulo={`Servicio #${s.id}`}
        subtitulo={[
          `${(s as any).clientes?.nombre} — ${s.sedes?.nombre ?? "Sin sede"}`,
          s.condicion === "contrato" ? `Contrato ${(s as any).contratos?.nombre ?? ""} (${mesAnio(s.periodo)})` : null,
          (s.facturas as any)?.numero ? `Factura ${(s.facturas as any).numero}` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        migas={[{ texto: "Servicios", href: "/servicios" }, { texto: `#${s.id}` }]}
        acciones={
          <div className="flex items-center gap-2">
            <a
              href={`/servicios/${s.id}/certificado`}
              className="inline-flex cursor-pointer items-center gap-1 rounded border bg-card px-3 py-1.5 text-sm hover:bg-accent"
            >
              <FileText className="h-4 w-4" /> Certificado PDF
            </a>
            <BotonVistaPrevia href={`/servicios/${s.id}/certificado`} />
            <EstadoServicioBadge estado={s.estado} />
          </div>
        }
      />

      <AvisoError mensaje={error} />

      {s.condicion === "sin_documento" && (
        <div className="flex flex-col gap-2 rounded border border-warning bg-warning/10 p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">Servicio ejecutado sin cotización ni factura (registro anterior)</span>
            {documentacion ? (
              <BadgeDocumentacion estado={documentacion} />
            ) : (
              <span className="rounded bg-success px-2 py-1 text-xs font-medium text-success-foreground">Documentado</span>
            )}
          </div>
          {autorizacion && (
            <p>
              Autorizado por {(autorizacion.perfiles as any)?.nombre ?? "—"} el {fechaCorta(autorizacion.autorizado_at)}. Motivo: {autorizacion.motivo}
            </p>
          )}
          {documentacion && gestor && <p>Para documentarlo, asocia una factura en la sección «Asociar a».</p>}
        </div>
      )}

      {gestor && s.estado !== "terminado" && (
        <form action={cambiarEstadoServicio} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="servicio_id" value={s.id} />
          {s.estado === "programado" && (
            <button name="estado" value="en_curso" className={botonPrim}>Iniciar servicio</button>
          )}
          {s.estado === "en_curso" && (
            <button name="estado" value="terminado" className={botonPrim}>Finalizar servicio</button>
          )}
          <span className="text-xs text-muted-foreground">
            Para finalizar se requiere al menos una visita, el nombre del receptor y su firma.
          </span>
        </form>
      )}

      {/* Asociar a */}
      <Card titulo="Asociar a">
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-muted-foreground">
            Opcional: vincula el servicio a una solicitud, factura o inspección del mismo cliente. No cambia el estado de ninguno.
          </p>
          <div className="flex flex-wrap gap-4">
            {inspeccionId && (
              <Link href={`/checklist/${inspeccionId}`} className="text-primary hover:underline">
                Inspección {inspeccion?.numero ?? `#${inspeccionId}`}
              </Link>
            )}
            {(s as any).solicitud_id && (
              <Link href={`/solicitudes/${(s as any).solicitud_id}`} className="text-primary hover:underline">
                Solicitud #{(s as any).solicitud_id}
              </Link>
            )}
            {s.factura_id && (
              <Link href={`/facturas/${s.factura_id}`} className="text-primary hover:underline">
                Factura {(s.facturas as any)?.numero ?? `#${s.factura_id}`}
              </Link>
            )}
            {!(s as any).solicitud_id && !s.factura_id && !inspeccionId && (
              <span className="text-muted-foreground">Sin vínculos.</span>
            )}
          </div>
          {gestor && (
            <form action={asociarServicio} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <input type="hidden" name="servicio_id" value={s.id} />
              <SelectorVinculo nombre="inspeccion_id" opciones={inspecciones} valor={inspeccionId} className={campo} />
              <SelectorVinculo nombre="solicitud_id" opciones={solicitudes} valor={(s as any).solicitud_id ?? null} className={campo} />
              <SelectorVinculo nombre="factura_id" opciones={facturas} valor={s.factura_id ?? null} className={campo} />
              <button className={botonSec}>Guardar vínculos</button>
            </form>
          )}
        </div>
      </Card>

      {inspeccionId && (
        <Card titulo="Puntos «No» de la inspección">
          <div className="flex flex-col gap-3 text-sm">
            {puntosNo.map((p: any) => {
              const registrado = itemsConHallazgo.has(p.id);
              return (
                <div key={p.id} className="flex flex-col gap-2 rounded border p-3">
                  <div>
                    <p className="font-medium">
                      {p.seccion} · {p.item}
                    </p>
                    {p.observaciones && <p className="text-muted-foreground">{p.observaciones}</p>}
                    {p.recomendaciones && <p className="text-muted-foreground">Recomendación: {p.recomendaciones}</p>}
                  </div>
                  {registrado ? (
                    <span className="text-xs text-success">Ya registrado como hallazgo.</span>
                  ) : editable && visitasDelServicio.length ? (
                    <form action={registrarHallazgoDesdeInspeccion} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                      <input type="hidden" name="servicio_id" value={s.id} />
                      <input type="hidden" name="inspeccion_item_id" value={p.id} />
                      <select name="visita_id" required className={campo} aria-label="Visita">
                        {visitasDelServicio.map((v) => (
                          <option key={v.id} value={v.id}>{v.etiqueta}</option>
                        ))}
                      </select>
                      {p.areaId ? (
                        <span className="self-center text-xs text-muted-foreground">Área: {p.seccion}</span>
                      ) : (
                        <select name="area_id" required className={campo} aria-label="Área observada">
                          <option value="">Elige el área</option>
                          {areas?.map((a: any) => (
                            <option key={a.id} value={a.id}>{a.nombre}</option>
                          ))}
                        </select>
                      )}
                      <button className={botonSec}>Registrar como hallazgo</button>
                    </form>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {editable ? "Agrega una visita para registrarlo como hallazgo." : "Sin hallazgo registrado."}
                    </span>
                  )}
                </div>
              );
            })}
            {!puntosNo.length && <p className="text-muted-foreground">La inspección no tiene puntos en «No».</p>}
          </div>
        </Card>
      )}

      {/* Información general */}
      <Card titulo="Información general">
        <form action={guardarReceptor} className="grid gap-3 text-sm sm:grid-cols-2">
          <input type="hidden" name="servicio_id" value={s.id} />
          <label className="flex flex-col gap-1">
            Frecuencia
            {editable ? (
              <input name="frecuencia" defaultValue={s.frecuencia ?? ""} className={campo} />
            ) : (
              <span>{s.frecuencia ?? "—"}</span>
            )}
          </label>
          <label className="flex flex-col gap-1">
            Personal receptor del servicio
            {editable ? (
              <input name="receptor_nombre" defaultValue={s.receptor_nombre ?? ""} className={campo} />
            ) : (
              <span>{s.receptor_nombre ?? "—"}</span>
            )}
          </label>
          {editable && (
            <div className="sm:col-span-2">
              <button className={botonSec}>Guardar</button>
            </div>
          )}
        </form>
      </Card>

      {/* Personal */}
      <Card titulo="Personal asignado">
        <div className="flex flex-col gap-3 text-sm">
          {personal?.map((p: any) => (
            <form key={`${p.perfil_id}-${p.funcion}`} action={quitarPersonal} className="flex items-center justify-between gap-2 border-b py-1">
              <input type="hidden" name="servicio_id" value={s.id} />
              <input type="hidden" name="perfil_id" value={p.perfil_id} />
              <input type="hidden" name="funcion" value={p.funcion} />
              <span>
                {p.perfiles?.nombre} <span className="text-xs text-muted-foreground">· {FUNCIONES[p.funcion]}</span>
              </span>
              {gestor && editable && <Borrar etiqueta="Quitar del servicio" />}
            </form>
          ))}
          {!personal?.length && <p className="text-muted-foreground">Aún no hay personal asignado.</p>}

          {gestor && editable && (
            <form action={agregarPersonal} className="grid gap-2 rounded bg-muted p-3 sm:grid-cols-[1fr_1fr_auto]">
              <input type="hidden" name="servicio_id" value={s.id} />
              <select name="perfil_id" required className={campo} aria-label="Persona">
                {empleados?.map((e: any) => (
                  <option key={e.id} value={e.id}>{e.nombre}</option>
                ))}
              </select>
              <select name="funcion" className={campo} aria-label="Función">
                <option value="supervisor">Supervisor técnico</option>
                <option value="aplicador">Técnico aplicador</option>
              </select>
              <button className={botonPrim}>Asignar</button>
            </form>
          )}
        </div>
      </Card>

      {/* Visitas */}
      {visitas?.map((v: any) => (
        <Card
          key={v.id}
          titulo={`Visita del ${fechaCorta(v.fecha)} · ${TURNOS[v.turno]}`}
          acciones={
            <div className="flex items-center gap-2">
              <span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${ESTADOS_AGENDA[v.estado as EstadoAgenda]?.color ?? ""}`}>
                {ESTADOS_AGENDA[v.estado as EstadoAgenda]?.texto ?? v.estado}
              </span>
              {editable && (v.estado === "programada" || v.estado === "reprogramada") && (
                <form action={marcarVisitaRealizada}>
                  <input type="hidden" name="visita_id" value={v.id} />
                  <button className="cursor-pointer rounded border bg-card px-2 py-1 text-xs hover:bg-accent">
                    Marcar realizada
                  </button>
                </form>
              )}
              {editable && (
                <form action={eliminarVisita}>
                  <input type="hidden" name="visita_id" value={v.id} />
                  <Borrar etiqueta="Eliminar visita" />
                </form>
              )}
            </div>
          }
        >
          <div className="flex flex-col gap-5 text-sm">
            {/* Aplicaciones */}
            <section className="flex flex-col gap-2">
              <h3 className="font-semibold">Productos aplicados</h3>
              {v.aplicaciones?.map((a: any) => (
                <form key={a.id} action={eliminarAplicacion} className="flex items-start justify-between gap-2 border-b py-1">
                  <input type="hidden" name="visita_id" value={v.id} />
                  <input type="hidden" name="aplicacion_id" value={a.id} />
                  <span>
                    <span className="font-medium">{a.producto}</span>
                    {a.ingrediente_activo ? ` (${a.ingrediente_activo})` : ""}
                    <span className="block text-xs text-muted-foreground">
                      {[a.areas?.nombre, a.dosis && `Dosis: ${a.dosis}`, a.plaga_objetivo && `Plaga: ${a.plaga_objetivo}`, a.metodo]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {editable && <Borrar etiqueta="Eliminar aplicación" />}
                </form>
              ))}
              {!v.aplicaciones?.length && <p className="text-muted-foreground">Sin productos registrados.</p>}

              {editable && (
                <form action={registrarAplicacion} className="grid gap-2 rounded bg-muted p-3 sm:grid-cols-3">
                  <input type="hidden" name="visita_id" value={v.id} />
                  <input name="producto" required list={`productos-${v.id}`} placeholder="Producto *" className={campo} />
                  <datalist id={`productos-${v.id}`}>
                    {productos?.map((p: any) => (
                      <option key={p.nombre} value={p.nombre}>{p.ingrediente_activo ?? ""}</option>
                    ))}
                  </datalist>
                  <input name="ingrediente_activo" placeholder="Ingrediente activo" className={campo} />
                  <input name="dosis" placeholder="Dosis" className={campo} />
                  <input name="plaga_objetivo" list={`plagas-${v.id}`} placeholder="Plaga objetivo" className={campo} />
                  <datalist id={`plagas-${v.id}`}>
                    {plagas?.map((p: any) => (
                      <option key={p.nombre} value={p.nombre} />
                    ))}
                  </datalist>
                  <select name="metodo" className={campo} aria-label="Método">
                    <option value="">Método</option>
                    <option>Aspersión</option>
                    <option>Nebulización</option>
                    <option>Cebo</option>
                    <option>Gel</option>
                  </select>
                  <select name="area_id" className={campo} aria-label="Área">
                    <option value="">Área (opcional)</option>
                    {areas?.map((a: any) => (
                      <option key={a.id} value={a.id}>{a.nombre}</option>
                    ))}
                  </select>
                  <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
                    <button className={`${botonSec} sm:self-start`}>+ Producto</button>
                    <span className="text-xs text-muted-foreground">
                      Si eliges un producto del catálogo, el ingrediente, la dosis y el método vacíos se completan solos.
                    </span>
                  </div>
                </form>
              )}
            </section>

            {/* Hallazgos */}
            <section className="flex flex-col gap-3">
              <h3 className="font-semibold">Hallazgos</h3>
              {v.hallazgos?.map((h: any) => (
                <div key={h.id} className="flex flex-col gap-2 rounded border p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{h.areas?.nombre}</p>
                      <p>{h.hallazgo}</p>
                      {h.recomendacion && (
                        <p className="text-muted-foreground">Recomendación: {h.recomendacion}</p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Supervisor: {h.perfiles?.nombre ?? "—"} · Receptor: {h.receptor_nombre ?? "—"}
                      </p>
                    </div>
                    {editable && (
                      <form action={eliminarHallazgo}>
                        <input type="hidden" name="visita_id" value={v.id} />
                        <input type="hidden" name="hallazgo_id" value={h.id} />
                        <Borrar etiqueta="Eliminar hallazgo" />
                      </form>
                    )}
                  </div>

                  {!!h.hallazgo_fotos?.length && (
                    <div className="flex flex-wrap gap-2">
                      {h.hallazgo_fotos.map((f: any) => {
                        const url = urls.get(f.storage_path);
                        return url ? (
                          <a key={f.id} href={url} target="_blank" rel="noreferrer">
                            <img src={url} alt="Evidencia del hallazgo" className="h-24 w-24 rounded border object-cover" />
                          </a>
                        ) : null;
                      })}
                    </div>
                  )}
                  {editable && <SubirFotos servicioId={s.id} hallazgoId={h.id} />}

                  {editable || gestor ? (
                    <form action={guardarPlanHallazgo} className="grid gap-2 rounded bg-muted p-3 sm:grid-cols-2">
                      <input type="hidden" name="hallazgo_id" value={h.id} />
                      <p className="text-xs font-medium sm:col-span-2">Plan de acción</p>
                      <select name="plan_estado" defaultValue={h.plan_estado ?? ""} className={campo} aria-label="Estado del plan de acción">
                        <option value="">Estado</option>
                        {Object.entries(PLAN_ESTADOS).map(([valor, texto]) => (
                          <option key={valor} value={valor}>{texto}</option>
                        ))}
                      </select>
                      <input type="date" name="plan_fecha" defaultValue={h.plan_fecha ?? ""} className={campo} aria-label="Fecha del plan de acción" />
                      <input name="plan_responsable" defaultValue={h.plan_responsable ?? ""} placeholder="Responsable" className={campo} />
                      <input name="plan_observaciones" defaultValue={h.plan_observaciones ?? ""} placeholder="Observaciones" className={campo} />
                      <button className={`${botonSec} sm:self-start`}>Guardar plan</button>
                    </form>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Plan de acción: {textoPlan(h)}
                      {h.plan_responsable ? ` · Responsable: ${h.plan_responsable}` : ""}
                      {h.plan_observaciones ? ` · ${h.plan_observaciones}` : ""}
                    </p>
                  )}
                </div>
              ))}
              {!v.hallazgos?.length && <p className="text-muted-foreground">Sin hallazgos registrados.</p>}

              {editable && (
                <form action={registrarHallazgo} className="grid gap-2 rounded bg-muted p-3 sm:grid-cols-2">
                  <input type="hidden" name="visita_id" value={v.id} />
                  <select name="area_id" required className={campo} aria-label="Área observada">
                    {areas?.map((a: any) => (
                      <option key={a.id} value={a.id}>{a.nombre}</option>
                    ))}
                  </select>
                  <select name="supervisor_id" defaultValue={perfil.id} className={campo} aria-label="Supervisor técnico">
                    {empleados?.map((e: any) => (
                      <option key={e.id} value={e.id}>{e.nombre}</option>
                    ))}
                  </select>
                  <textarea name="hallazgo" required rows={2} placeholder="Hallazgo detectado *" className={`${campo} sm:col-span-2`} />
                  <textarea name="recomendacion" rows={2} placeholder="Recomendación técnica inmediata" className={`${campo} sm:col-span-2`} />
                  <input name="receptor_nombre" defaultValue={s.receptor_nombre ?? ""} placeholder="Personal receptor" className={campo} />
                  <select name="plan_estado" defaultValue="" className={campo} aria-label="Estado del plan de acción">
                    <option value="">Plan de acción: estado</option>
                    {Object.entries(PLAN_ESTADOS).map(([valor, texto]) => (
                      <option key={valor} value={valor}>{texto}</option>
                    ))}
                  </select>
                  <input type="date" name="plan_fecha" className={campo} aria-label="Fecha del plan de acción" />
                  <input name="plan_responsable" placeholder="Plan de acción: responsable" className={campo} />
                  <input name="plan_observaciones" placeholder="Plan de acción: observaciones" className={campo} />
                  <button className={`${botonSec} sm:self-start`}>+ Hallazgo</button>
                </form>
              )}
              {editable && !areas?.length && (
                <p className="text-xs text-warning-foreground">
                  La sede no tiene áreas registradas: agrégalas en Clientes y sedes para registrar hallazgos.
                </p>
              )}
            </section>
          </div>
        </Card>
      ))}

      {editable && (
        <Card titulo="Agregar visita">
          <form action={agregarVisita} className="grid gap-2 text-sm sm:grid-cols-[1fr_1fr_auto]">
            <input type="hidden" name="servicio_id" value={s.id} />
            <input type="date" name="fecha" required className={campo} aria-label="Fecha" />
            <select name="turno" className={campo} aria-label="Turno">
              <option value="dia">Día</option>
              <option value="noche">Noche</option>
            </select>
            <button className={botonPrim}>+ Visita</button>
          </form>
        </Card>
      )}

      {/* Firma */}
      <Card titulo="Firma del receptor del servicio">
        <div className="flex flex-col gap-3 text-sm">
          <p>
            Receptor: <span className="font-medium">{s.receptor_nombre ?? "— (guárdalo en Información general)"}</span>
          </p>
          {s.receptor_firma_url && urls.get(s.receptor_firma_url) && (
            <img
              src={urls.get(s.receptor_firma_url)}
              alt="Firma del receptor"
              className="h-24 self-start rounded border bg-white"
            />
          )}
          {editable && <Firma servicioId={s.id} />}
        </div>
      </Card>
    </>
  );
}

export default function ServicioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Detalle params={params} searchParams={searchParams} />
    </Suspense>
  );
}
