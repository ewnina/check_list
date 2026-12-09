import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireSesion } from "@/lib/auth";
import { EstadoBadge, EstadoCotizacionBadge, EstadoFacturaBadge, EstadoServicioBadge, fechaCorta, moneda } from "@/lib/fumi";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { PanelPaso, Pasos, type DatosPaso, type EstadoPaso } from "@/components/layout/pasos";
import { ContentHeader } from "@/components/layout/content-header";
import { iniciarEvaluacion } from "../acciones";
import { generarCotizacion } from "@/app/(app)/cotizaciones/acciones";
import { generarFactura } from "@/app/(app)/facturas/acciones";
import { crearServicio } from "@/app/(app)/servicios/acciones";

const boton = "rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90";

async function Detalle({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; paso?: string }>;
}) {
  const { id } = await params;
  const { error, paso } = await searchParams;
  const { supabase, perfil, esEmpleado } = await requireSesion();
  const esAdmin = perfil.rol === "admin";
  const esGestor = esAdmin || perfil.rol === "supervisor";

  const { data: s } = await supabase
    .from("solicitudes")
    .select("*, clientes(nombre, contacto, telefono), sedes(nombre)")
    .eq("id", Number(id))
    .single();
  if (!s) notFound();

  const { data: evaluaciones } = await supabase
    .from("evaluaciones")
    .select("id, fecha, completada, perfiles(nombre)")
    .eq("solicitud_id", s.id)
    .order("id");

  const { data: facturas } = await supabase
    .from("facturas")
    .select("id, numero, fecha, total, estado")
    .eq("solicitud_id", s.id)
    .order("id");
  const hayFacturaActiva = !!facturas?.some((f: any) => f.estado !== "anulada");

  const facturaIds = (facturas ?? []).map((f: any) => f.id);
  const { data: servicios } = facturaIds.length
    ? await supabase.from("servicios").select("id, estado, factura_id").in("factura_id", facturaIds)
    : { data: [] as any[] };
  const facturasSinServicio = (facturas ?? []).filter(
    (f: any) =>
      (f.estado === "emitida" || f.estado === "pagada") &&
      !servicios?.some((sv: any) => sv.factura_id === f.id),
  );

  const { data: cotizaciones } = await supabase
    .from("cotizaciones")
    .select("id, numero, fecha, total, estado")
    .eq("solicitud_id", s.id)
    .order("id");
  const hayCotizacionVigente = !!cotizaciones?.some((c: any) => ["borrador", "enviada", "aprobada"].includes(c.estado));
  const cotizacionAprobada = !!cotizaciones?.some((c: any) => c.estado === "aprobada");

  const evaluacionCompleta = !!evaluaciones?.some((e: any) => e.completada);
  const facturaEmitida = (facturas ?? []).some((f: any) => f.estado === "emitida" || f.estado === "pagada");
  const servicioTerminado = !!servicios?.some((sv: any) => sv.estado === "terminado");

  const pasoEvaluacion: EstadoPaso = evaluacionCompleta ? "completado" : "actual";
  const pasoCotizacion: EstadoPaso = !evaluacionCompleta ? "bloqueado" : cotizacionAprobada ? "completado" : "actual";
  const pasoFactura: EstadoPaso =
    !cotizacionAprobada && !facturas?.length ? "bloqueado" : facturaEmitida ? "completado" : "actual";
  const pasoServicio: EstadoPaso = !facturaEmitida ? "bloqueado" : servicioTerminado ? "completado" : "actual";

  const hayCotizacion = esAdmin || !!cotizaciones?.length;
  const hayFactura = esEmpleado || !!facturas?.length;
  const base = `/solicitudes/${s.id}`;
  const definidos: { clave: string; titulo: string; estado: EstadoPaso }[] = [
    { clave: "evaluacion", titulo: "Evaluación", estado: pasoEvaluacion },
    ...(hayCotizacion ? [{ clave: "cotizacion", titulo: "Cotización", estado: pasoCotizacion }] : []),
    ...(hayFactura ? [{ clave: "factura", titulo: "Factura", estado: pasoFactura }] : []),
    ...(esEmpleado ? [{ clave: "servicio", titulo: "Servicio", estado: pasoServicio }] : []),
  ];
  const pasos: (DatosPaso & { clave: string })[] = definidos.map((p, i) => ({
    ...p,
    numero: i + 1,
    href: `${base}?paso=${p.clave}`,
  }));
  const elegido = pasos.find((p) => p.clave === paso) ?? pasos.find((p) => p.estado === "actual") ?? pasos[pasos.length - 1];
  const seleccion = elegido.clave;
  const numeroDe = (clave: string) => pasos.find((p) => p.clave === clave)?.numero ?? 0;

  return (
    <>
      <ContentHeader
        titulo={`Solicitud #${s.id}`}
        subtitulo={`${s.clientes?.nombre} — ${s.sedes?.nombre}`}
        migas={[{ texto: "Solicitudes", href: "/solicitudes" }, { texto: `#${s.id}` }]}
        acciones={<EstadoBadge estado={s.estado} />}
      />

      <AvisoError mensaje={error} />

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
        </dl>
      </Card>

      <Pasos pasos={pasos} seleccionado={elegido.numero} />

      {seleccion === "evaluacion" && (
        <PanelPaso numero={numeroDe("evaluacion")} titulo="Evaluación de áreas" estado={pasoEvaluacion}>
          <div className="flex flex-col gap-3">
            {evaluaciones?.map((e: any) => (
              <Link
                key={e.id}
                href={`/evaluaciones/${e.id}`}
                className="flex justify-between rounded border p-3 text-sm hover:bg-accent"
              >
                <span>
                  Inspección del {fechaCorta(e.fecha)} · Team líder: {e.perfiles?.nombre ?? "—"}
                </span>
                <span>{e.completada ? "Completada" : "En curso"}</span>
              </Link>
            ))}

            {esEmpleado && !evaluaciones?.length && (
              <form action={iniciarEvaluacion}>
                <input type="hidden" name="solicitud_id" value={s.id} />
                <button className={boton}>Iniciar evaluación (checklist)</button>
              </form>
            )}

            {!esEmpleado && !evaluaciones?.length && (
              <p className="text-sm text-muted-foreground">
                Un técnico revisará tu solicitud y programará la inspección.
              </p>
            )}
          </div>
        </PanelPaso>
      )}

      {seleccion === "cotizacion" && (
        <PanelPaso numero={numeroDe("cotizacion")} titulo="Cotización" estado={pasoCotizacion}>
          <div className="flex flex-col gap-3">
            {pasoCotizacion === "bloqueado" && (
              <p className="text-sm text-muted-foreground">Disponible cuando la evaluación esté finalizada.</p>
            )}

            {cotizaciones?.map((c: any) => (
              <Link
                key={c.id}
                href={`/cotizaciones/${c.id}`}
                className="flex items-center justify-between rounded border p-3 text-sm hover:bg-accent"
              >
                <span>
                  {c.numero ?? `#${c.id}`} · {fechaCorta(c.fecha)} · {moneda(c.total)}
                </span>
                <EstadoCotizacionBadge estado={c.estado} />
              </Link>
            ))}

            {esAdmin && s.estado === "evaluada" && !hayCotizacionVigente && (
              <form action={generarCotizacion}>
                <input type="hidden" name="solicitud_id" value={s.id} />
                <button className={boton}>Generar cotización</button>
              </form>
            )}

            {pasoCotizacion !== "bloqueado" && !cotizaciones?.length && !(esAdmin && s.estado === "evaluada") && (
              <p className="text-sm text-muted-foreground">Aún no hay cotizaciones para esta solicitud.</p>
            )}
          </div>
        </PanelPaso>
      )}

      {seleccion === "factura" && (
        <PanelPaso numero={numeroDe("factura")} titulo="Factura" estado={pasoFactura}>
          <div className="flex flex-col gap-3">
            {pasoFactura === "bloqueado" && (
              <p className="text-sm text-muted-foreground">
                Disponible cuando la cotización esté aprobada por el cliente.
              </p>
            )}

            {facturas?.map((f: any) => (
              <Link
                key={f.id}
                href={`/facturas/${f.id}`}
                className="flex items-center justify-between rounded border p-3 text-sm hover:bg-accent"
              >
                <span>
                  {f.numero ?? `#${f.id}`} · {fechaCorta(f.fecha)} · {moneda(f.total)}
                </span>
                <EstadoFacturaBadge estado={f.estado} />
              </Link>
            ))}

            {esAdmin && s.estado === "evaluada" && cotizacionAprobada && !hayFacturaActiva && (
              <form action={generarFactura}>
                <input type="hidden" name="solicitud_id" value={s.id} />
                <button className={boton}>Generar factura</button>
              </form>
            )}

            {pasoFactura !== "bloqueado" && !facturas?.length && !(esAdmin && s.estado === "evaluada" && cotizacionAprobada) && (
              <p className="text-sm text-muted-foreground">Aún no hay facturas para esta solicitud.</p>
            )}
          </div>
        </PanelPaso>
      )}

      {seleccion === "servicio" && (
        <PanelPaso numero={numeroDe("servicio")} titulo="Servicio" estado={pasoServicio}>
          <div className="flex flex-col gap-3">
            {servicios?.map((sv: any) => (
              <Link
                key={sv.id}
                href={`/servicios/${sv.id}`}
                className="flex items-center justify-between rounded border p-3 text-sm hover:bg-accent"
              >
                <span>Servicio #{sv.id}</span>
                <EstadoServicioBadge estado={sv.estado} />
              </Link>
            ))}
            {esGestor &&
              facturasSinServicio.map((f: any) => (
                <form key={f.id} action={crearServicio}>
                  <input type="hidden" name="factura_id" value={f.id} />
                  <button className={boton}>Iniciar servicio ({f.numero ?? `factura #${f.id}`})</button>
                </form>
              ))}

            {!servicios?.length && !(esGestor && facturasSinServicio.length) && (
              <p className="rounded border border-warning bg-warning/10 p-3 text-sm">
                {!hayFacturaActiva
                  ? "Para iniciar el servicio primero genera y emite la factura."
                  : facturas?.some((f: any) => f.estado === "borrador")
                    ? "La factura está en borrador: emítela (con subtotal mayor a cero) para poder iniciar el servicio."
                    : !esGestor
                      ? "Solo un administrador o supervisor puede iniciar el servicio."
                      : "No hay una factura emitida o pagada sin servicio."}
              </p>
            )}
          </div>
        </PanelPaso>
      )}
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
