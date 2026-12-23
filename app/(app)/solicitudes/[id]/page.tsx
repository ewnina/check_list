import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarPlus } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { mesAnio } from "@/lib/contratos";
import { ESTADOS, EstadoBadge, EstadoCotizacionBadge, EstadoFacturaBadge, EstadoServicioBadge, fechaCorta, moneda } from "@/lib/fumi";
import { ESTADOS_MANUALES } from "@/lib/solicitudes";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { cambiarEstadoSolicitud } from "../acciones";

const boton = "rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90";
const fila = "flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-sm hover:bg-accent";

function Grupo({ titulo, vacio, children, hayFilas }: { titulo: string; vacio: string; children?: React.ReactNode; hayFilas: boolean }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{titulo}</h3>
      {hayFilas ? children : <p className="text-sm text-muted-foreground">{vacio}</p>}
    </section>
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
  const { supabase, perfil, esEmpleado } = await requireSesion();
  const esGestor = perfil.rol === "admin" || perfil.rol === "supervisor";

  const { data: s } = await supabase
    .from("solicitudes")
    .select("*, clientes(nombre, contacto, telefono), sedes(nombre)")
    .eq("id", Number(id))
    .single();
  if (!s) notFound();

  const [{ data: inspecciones }, { data: cotizaciones }, { data: facturas }, { data: servicios }, { data: serviciosContrato }] =
    await Promise.all([
      supabase.from("inspecciones").select("id, numero, fecha_hora, estado, team_leader_nombre").eq("solicitud_id", s.id).order("id"),
      supabase.from("cotizaciones").select("id, numero, fecha, total, estado").eq("solicitud_id", s.id).order("id"),
      supabase.from("facturas").select("id, numero, fecha, total, estado").eq("solicitud_id", s.id).order("id"),
      supabase.from("servicios").select("id, estado, created_at, periodo").eq("solicitud_id", s.id).order("id"),
      s.contrato_id
        ? supabase
            .from("servicios")
            .select("id, estado, periodo")
            .eq("contrato_id", s.contrato_id)
            .or(s.sede_id ? `sede_id.eq.${s.sede_id},sede_id.is.null` : "sede_id.is.null")
            .order("periodo", { ascending: false })
            .limit(12)
        : Promise.resolve({ data: [] as any[] }),
    ]);

  const { data: agendadas } = esEmpleado
    ? await supabase.from("actividades").select("id, fecha, estado").eq("solicitud_id", s.id).order("fecha")
    : { data: [] as any[] };
  const hrefAgendar = `/agenda/nueva?tipo=solicitud&solicitud_id=${s.id}${s.fecha_preferida ? `&fecha=${s.fecha_preferida}` : ""}`;

  const opcionesEstado = [...ESTADOS_MANUALES] as string[];
  if (!opcionesEstado.includes(s.estado)) opcionesEstado.unshift(s.estado);

  return (
    <>
      <ContentHeader
        titulo={`Solicitud #${s.id}`}
        subtitulo={`${s.clientes?.nombre} — ${s.sedes?.nombre}`}
        migas={[{ texto: "Solicitudes", href: "/solicitudes" }, { texto: `#${s.id}` }]}
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            {esGestor && (
              <Link
                href={hrefAgendar}
                className="inline-flex cursor-pointer items-center gap-1 rounded border bg-card px-3 py-1.5 text-sm hover:bg-accent"
              >
                <CalendarPlus className="h-4 w-4" /> Agregar a la agenda
              </Link>
            )}
            <EstadoBadge estado={s.estado} />
          </div>
        }
      />

      <AvisoError mensaje={error} />
      {!!agendadas?.length && (
        <p className="rounded border border-info bg-info/10 p-3 text-sm">
          Agendada en la agenda el{" "}
          {agendadas.map((a: any, i: number) => (
            <span key={a.id}>
              {i > 0 && ", "}
              <Link href={`/agenda?y=${Number(a.fecha.slice(0, 4))}&m=${Number(a.fecha.slice(5, 7))}&d=${a.fecha}`} className="text-primary hover:underline">
                {fechaCorta(a.fecha)}
              </Link>
            </span>
          ))}
          .
        </p>
      )}

      <Card titulo="Datos de la solicitud">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">Descripción</dt>
            <dd>{s.descripcion}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Plagas</dt>
            <dd>{s.plagas ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Frecuencia</dt>
            <dd>{s.frecuencia ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Fecha preferida</dt>
            <dd>{fechaCorta(s.fecha_preferida)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Contacto</dt>
            <dd>
              {s.clientes?.contacto ?? "—"} {s.clientes?.telefono ? `· ${s.clientes.telefono}` : ""}
            </dd>
          </div>
          {s.contrato_id && esGestor && (
            <div>
              <dt className="text-muted-foreground">Contrato</dt>
              <dd>
                <Link href={`/admin/contratos/${s.contrato_id}`} className="text-primary hover:underline">
                  Ver contrato
                </Link>
              </dd>
            </div>
          )}
        </dl>
      </Card>

      {esGestor && (
        <Card titulo="Estado de la solicitud">
          <form action={cambiarEstadoSolicitud} className="flex flex-wrap items-end gap-2 text-sm">
            <input type="hidden" name="solicitud_id" value={s.id} />
            <label className="flex flex-col gap-1">
              Estado (se cambia a mano; ningún documento lo modifica)
              <select name="estado" defaultValue={s.estado} className="rounded border bg-card px-3 py-2">
                {opcionesEstado.map((e) => (
                  <option key={e} value={e}>
                    {ESTADOS[e]?.texto ?? e}
                  </option>
                ))}
              </select>
            </label>
            <button className="cursor-pointer rounded border bg-card px-4 py-2 hover:bg-accent">Guardar estado</button>
          </form>
        </Card>
      )}

      <Card titulo="Documentos asociados">
        <div className="flex flex-col gap-5">
          <Grupo
            titulo="Inspecciones"
            hayFilas={!!inspecciones?.length}
            vacio={esEmpleado ? "Ninguna inspección asociada." : "Un técnico revisará tu solicitud y programará la inspección."}
          >
            {inspecciones?.map((e: any) => (
              <Link key={e.id} href={`/checklist/${e.id}`} className={fila}>
                <span>
                  {e.numero ?? `#${e.id}`} · {fechaCorta(e.fecha_hora)} · Team líder: {e.team_leader_nombre ?? "—"}
                </span>
                <span>{e.estado === "finalizada" ? "Finalizada" : "Borrador"}</span>
              </Link>
            ))}
          </Grupo>
          {esEmpleado && (
            <Link href={`/checklist/nuevo?solicitud=${s.id}`} className={`${boton} inline-block self-start`}>
              Nueva inspección para esta solicitud
            </Link>
          )}

          <Grupo titulo="Cotizaciones" hayFilas={!!cotizaciones?.length} vacio="Ninguna cotización asociada.">
            {cotizaciones?.map((c: any) => (
              <Link key={c.id} href={`/cotizaciones/${c.id}`} className={fila}>
                <span>
                  {c.numero ?? `#${c.id}`} · {fechaCorta(c.fecha)} · {moneda(c.total)}
                </span>
                <EstadoCotizacionBadge estado={c.estado} />
              </Link>
            ))}
          </Grupo>

          <Grupo titulo="Facturas" hayFilas={!!facturas?.length} vacio="Ninguna factura asociada.">
            {facturas?.map((f: any) => (
              <Link key={f.id} href={`/facturas/${f.id}`} className={fila}>
                <span>
                  {f.numero ?? `#${f.id}`} · {fechaCorta(f.fecha)} · {moneda(f.total)}
                </span>
                <EstadoFacturaBadge estado={f.estado} />
              </Link>
            ))}
          </Grupo>

          {esEmpleado && (
            <Grupo titulo="Servicios" hayFilas={!!servicios?.length || !!serviciosContrato?.length} vacio="Ningún servicio asociado.">
              {servicios?.map((sv: any) => (
                <Link key={`s${sv.id}`} href={`/servicios/${sv.id}`} className={fila}>
                  <span>
                    Servicio #{sv.id} · {fechaCorta(sv.created_at)}
                  </span>
                  <EstadoServicioBadge estado={sv.estado} />
                </Link>
              ))}
              {serviciosContrato
                ?.filter((sv: any) => !servicios?.some((x: any) => x.id === sv.id))
                .map((sv: any) => (
                  <Link key={`c${sv.id}`} href={`/servicios/${sv.id}`} className={fila}>
                    <span>
                      Contrato · {mesAnio(sv.periodo)} · Servicio #{sv.id}
                    </span>
                    <EstadoServicioBadge estado={sv.estado} />
                  </Link>
                ))}
            </Grupo>
          )}
        </div>
      </Card>
    </>
  );
}

export default function SolicitudPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; paso?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Detalle params={params} searchParams={searchParams} />
    </Suspense>
  );
}
