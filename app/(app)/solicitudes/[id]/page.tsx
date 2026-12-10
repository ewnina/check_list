import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireSesion } from "@/lib/auth";
import { mesAnio } from "@/lib/contratos";
import { EstadoBadge, EstadoCotizacionBadge, EstadoFacturaBadge, EstadoServicioBadge, fechaCorta, moneda } from "@/lib/fumi";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { PanelPaso, Pasos, type DatosPaso, type EstadoPaso } from "@/components/layout/pasos";
import { ContentHeader } from "@/components/layout/content-header";
import { iniciarEvaluacion } from "../acciones";
import { BadgeDocumentacion } from "@/components/layout/badge-documentacion";
import { estadoDocumentacion } from "@/lib/documentacion";
import { hoyISO } from "@/lib/agenda/servidor";
import { generarCotizacion } from "@/app/(app)/cotizaciones/acciones";
import { generarFactura, generarFacturaSinCotizacion } from "@/app/(app)/facturas/acciones";
import { crearServicio, iniciarServicioAutorizado } from "@/app/(app)/servicios/acciones";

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
  const esContrato = !!s.contrato_id;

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

  const { data: servicios } = await supabase
    .from("servicios")
    .select("id, estado, factura_id, condicion, servicio_autorizaciones(autorizado_at)")
    .eq("solicitud_id", s.id)
    .order("id");
  const hoy = hoyISO();
  const facturasSinServicio = (facturas ?? []).filter(
    (f: any) =>
      (f.estado === "emitida" || f.estado === "pagada") &&
      !servicios?.some((sv: any) => sv.factura_id === f.id),
  );

  const { data: serviciosContrato } = esContrato
    ? await supabase
        .from("servicios")
        .select("id, estado, periodo")
        .eq("contrato_id", s.contrato_id)
        .or(`sede_id.eq.${s.sede_id},sede_id.is.null`)
        .order("periodo", { ascending: false })
        .limit(12)
    : { data: [] as any[] };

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
  const pasoFactura: EstadoPaso = !evaluacionCompleta
    ? "bloqueado"
    : facturaEmitida
      ? "completado"
      : cotizacionAprobada || facturas?.length || esAdmin
        ? "actual"
        : "bloqueado";
  const ejecutado = ["en_servicio", "completada"].includes(s.estado) || !!servicios?.length;
  const facturable = ["evaluada", "en_servicio", "completada"].includes(s.estado);
  const servicioContratoTerminado = !!serviciosContrato?.some((sv: any) => sv.estado === "terminado");
  const pasoServicio: EstadoPaso = esContrato
    ? !evaluacionCompleta
      ? "bloqueado"
      : servicioContratoTerminado
        ? "completado"
        : "actual"
    : servicioTerminado
      ? "completado"
      : servicios?.length || facturaEmitida || evaluacionCompleta
        ? "actual"
        : "bloqueado";

  const hayCotizacion = !esContrato && (esAdmin || !!cotizaciones?.length);
  const hayFactura = !esContrato && (esEmpleado || !!facturas?.length);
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

            {ejecutado && esAdmin && !hayCotizacionVigente && (
              <p className="rounded border border-warning bg-warning/10 p-3 text-sm">
                El servicio ya fue ejecutado: esta cotización será retroactiva.
              </p>
            )}

            {esAdmin && facturable && !hayCotizacionVigente && (
              <form action={generarCotizacion}>
                <input type="hidden" name="solicitud_id" value={s.id} />
                <button className={boton}>Generar cotización</button>
              </form>
            )}

            {pasoCotizacion !== "bloqueado" && !cotizaciones?.length && !(esAdmin && facturable) && (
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
                Disponible cuando la evaluación esté finalizada y la cotización aprobada por el cliente.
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

            {esAdmin && facturable && cotizacionAprobada && !hayFacturaActiva && (
              <form action={generarFactura}>
                <input type="hidden" name="solicitud_id" value={s.id} />
                <button className={boton}>Generar factura desde la cotización</button>
              </form>
            )}

            {esAdmin && facturable && !cotizacionAprobada && !hayFacturaActiva && evaluacionCompleta && (
              <form action={generarFacturaSinCotizacion} className="flex flex-col gap-2 rounded border border-warning bg-warning/10 p-3 text-sm">
                <input type="hidden" name="solicitud_id" value={s.id} />
                <p>
                  Sin cotización aprobada. Puedes facturar igual, pero el motivo queda registrado y la factura se marca como
                  excepción.
                </p>
                <label className="flex flex-col gap-1">
                  Motivo para facturar sin cotización
                  <textarea name="motivo" required minLength={5} maxLength={500} rows={2} className="rounded border bg-card px-3 py-2" />
                </label>
                <div>
                  <button className={boton}>Generar factura sin cotización</button>
                </div>
              </form>
            )}

            {pasoFactura !== "bloqueado" && !facturas?.length && !(esAdmin && facturable) && (
              <p className="text-sm text-muted-foreground">Aún no hay facturas para esta solicitud.</p>
            )}
          </div>
        </PanelPaso>
      )}

      {seleccion === "servicio" && esContrato && (
        <PanelPaso numero={numeroDe("servicio")} titulo="Servicio del contrato" estado={pasoServicio}>
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-muted-foreground">
              Esta solicitud es de un contrato: no lleva cotización ni factura. Las visitas viven dentro del servicio del mes del contrato.
            </p>
            {serviciosContrato?.map((sv: any) => (
              <Link
                key={sv.id}
                href={`/servicios/${sv.id}`}
                className="flex items-center justify-between rounded border p-3 hover:bg-accent"
              >
                <span>
                  {mesAnio(sv.periodo)} · Servicio #{sv.id}
                </span>
                <EstadoServicioBadge estado={sv.estado} />
              </Link>
            ))}
            {!serviciosContrato?.length && <p className="text-muted-foreground">Todavía no se ha abierto el servicio de ningún mes.</p>}
            {esGestor && (
              <Link href={`/admin/contratos/${s.contrato_id}`} className={`${boton} self-start`}>
                Ir al contrato para abrir el servicio del mes
              </Link>
            )}
          </div>
        </PanelPaso>
      )}

      {seleccion === "servicio" && !esContrato && (
        <PanelPaso numero={numeroDe("servicio")} titulo="Servicio" estado={pasoServicio}>
          <div className="flex flex-col gap-3">
            {servicios?.map((sv: any) => (
              <Link
                key={sv.id}
                href={`/servicios/${sv.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-sm hover:bg-accent"
              >
                <span>Servicio #{sv.id}</span>
                <span className="flex items-center gap-2">
                  <BadgeDocumentacion
                    estado={estadoDocumentacion(
                      { condicion: sv.condicion, factura_id: sv.factura_id, autorizado_at: (sv.servicio_autorizaciones as any)?.autorizado_at },
                      hoy,
                    )}
                  />
                  <EstadoServicioBadge estado={sv.estado} />
                </span>
              </Link>
            ))}
            {esGestor &&
              facturasSinServicio.map((f: any) => (
                <form key={f.id} action={crearServicio}>
                  <input type="hidden" name="factura_id" value={f.id} />
                  <button className={boton}>Iniciar servicio ({f.numero ?? `factura #${f.id}`})</button>
                </form>
              ))}

            {!servicios?.length && esGestor && s.estado === "evaluada" && (
              <form action={iniciarServicioAutorizado} className="flex flex-col gap-2 rounded border border-warning bg-warning/10 p-3 text-sm">
                <input type="hidden" name="solicitud_id" value={s.id} />
                <p>
                  {facturaEmitida
                    ? "Ya hay una factura emitida: usa el botón de arriba."
                    : "El servicio puede ejecutarse sin cotización ni factura con la autorización de un administrador o supervisor. Quedará «pendiente de documentar» hasta que se facture."}
                </p>
                {!facturaEmitida && (
                  <>
                    <label className="flex flex-col gap-1">
                      Motivo de la autorización
                      <textarea name="motivo" required minLength={5} maxLength={500} rows={2} className="rounded border bg-card px-3 py-2" />
                    </label>
                    <div>
                      <button className={boton}>Iniciar con autorización</button>
                    </div>
                  </>
                )}
              </form>
            )}

            {!servicios?.length && !esGestor && (
              <p className="rounded border border-warning bg-warning/10 p-3 text-sm">
                Solo un administrador o supervisor puede iniciar el servicio.
              </p>
            )}
            {!servicios?.length && esGestor && s.estado !== "evaluada" && !facturasSinServicio.length && (
              <p className="rounded border border-warning bg-warning/10 p-3 text-sm">
                {!evaluacionCompleta ? "Finaliza la evaluación para poder iniciar el servicio." : "No hay una factura emitida o pagada sin servicio."}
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
