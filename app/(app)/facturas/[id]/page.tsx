import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Download } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { EstadoFacturaBadge, fechaCorta, moneda } from "@/lib/fumi";
import { TIPOS_FACTURA, etiquetaNcf } from "@/lib/ncf";
import { AvisoError } from "@/components/layout/aviso-error";
import { ContentHeader } from "@/components/layout/content-header";
import { BotonVistaPrevia } from "@/components/layout/vista-previa";
import { SelectorVinculo } from "@/components/layout/selector-vinculo";
import { candidatosVinculo } from "@/lib/vinculos";
import { asociarFactura, guardarFactura, cambiarEstadoFactura } from "../acciones";

const campo = "border rounded px-3 py-2 bg-card w-full";

async function Detalle({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase, perfil } = await requireSesion();
  const esAdmin = perfil.rol === "admin";

  const { data: f } = await supabase
    .from("facturas")
    .select("*, clientes(nombre, rnc, direccion), contratos(nombre), sedes(nombre)")
    .eq("id", Number(id))
    .single();
  if (!f) notFound();

  const { data: lineas } = await supabase
    .from("factura_lineas")
    .select("id, descripcion, cantidad, precio_unitario, importe")
    .eq("factura_id", f.id)
    .order("id");

  const [solicitudes, cotizaciones, servicios, { data: servicioAsociado }] = esAdmin
    ? await Promise.all([
        candidatosVinculo(supabase, "solicitudes", f.cliente_id),
        candidatosVinculo(supabase, "cotizaciones", f.cliente_id),
        candidatosVinculo(supabase, "servicios", f.cliente_id),
        supabase.from("servicios").select("id").eq("factura_id", f.id).limit(1).maybeSingle(),
      ])
    : [[], [], [], { data: null }];
  const { data: visitasCobradas } = esAdmin
    ? await supabase
        .from("servicio_visitas")
        .select("id, fecha, servicio_id, servicios(sedes(nombre))")
        .eq("factura_id", f.id)
        .order("fecha")
    : { data: null };
  const sede: any = f.sedes;
  const cli: any = f.clientes;
  const editable = esAdmin && f.estado === "borrador";

  return (
    <>
      <ContentHeader
        titulo={`Factura ${f.numero ?? `#${f.id}`}`}
        subtitulo={`${cli?.nombre}${cli?.rnc ? ` · RNC ${cli.rnc}` : ""}${sede?.nombre ? ` — ${sede.nombre}` : ""}`}
        migas={[
          { texto: "Facturas", href: "/facturas" },
          ...(esAdmin && f.solicitud_id ? [{ texto: `Solicitud #${f.solicitud_id}`, href: `/solicitudes/${f.solicitud_id}` }] : []),
        ]}
        acciones={
          <div className="flex items-center gap-2">
            <a
              href={`/facturas/${f.id}/pdf`}
              className="inline-flex items-center gap-1 rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:opacity-90"
            >
              <Download className="h-4 w-4" /> Descargar PDF
            </a>
            <BotonVistaPrevia href={`/facturas/${f.id}/pdf`} />
            <EstadoFacturaBadge estado={f.estado} />
          </div>
        }
      />

      <AvisoError mensaje={error} />

      {f.contrato_id && f.periodo_desde && f.periodo_hasta && (
        <div className="rounded bg-card p-3 text-sm shadow-card">
          <p>
            <span className="text-muted-foreground">Contrato: </span>
            <Link href={`/admin/contratos/${f.contrato_id}`} className="text-primary hover:underline">
              {(f as any).contratos?.nombre}
            </Link>
            <span className="text-muted-foreground"> · Período: </span>
            {fechaCorta(f.periodo_desde)} al {fechaCorta(f.periodo_hasta)}
          </p>
          {!!visitasCobradas?.length && (
            <p className="mt-1 text-xs text-muted-foreground">
              Visitas cobradas ({visitasCobradas.length}):{" "}
              {visitasCobradas.map((v: any) => fechaCorta(v.fecha)).join(", ")}
            </p>
          )}
        </div>
      )}

      <form action={guardarFactura} className="flex flex-col gap-4">
        <input type="hidden" name="factura_id" value={f.id} />

        <label className="flex flex-col gap-1 text-sm max-w-48">
          Fecha
          {editable ? (
            <input type="date" name="fecha" defaultValue={f.fecha} className={campo} />
          ) : (
            <span>{fechaCorta(f.fecha)}</span>
          )}
        </label>

        <div className="flex flex-wrap items-start gap-6 text-sm">
          {editable ? (
            <label className="flex max-w-72 flex-col gap-1">
              Comprobante fiscal (NCF)
              <select name="ncf_tipo" defaultValue={f.ncf_tipo ?? ""} className={campo}>
                <option value="">Sin NCF</option>
                {TIPOS_FACTURA.map((t) => (
                  <option key={t} value={t}>{etiquetaNcf(t)}</option>
                ))}
              </select>
              <span className="text-xs text-muted-foreground">El NCF se asigna al emitir la factura.</span>
            </label>
          ) : (
            f.ncf_tipo &&
            !f.ncf && <p className="text-muted-foreground">Tipo de comprobante: {etiquetaNcf(f.ncf_tipo)}</p>
          )}
          {f.ncf && (
            <div>
              <p className="text-muted-foreground">NCF ({etiquetaNcf(f.ncf_tipo ?? f.ncf.slice(0, 3))})</p>
              <p className="font-mono text-base font-medium">{f.ncf}</p>
              <p className="text-xs text-muted-foreground">Válido hasta {fechaCorta(f.ncf_vence)}</p>
            </div>
          )}
        </div>

        <div className="divide-y rounded bg-card text-sm shadow-card">
          <div className="hidden grid-cols-[1fr_6rem_9rem_9rem_auto] gap-2 bg-muted px-3 py-2 font-semibold sm:grid">
            <span>Descripción</span>
            <span>Cantidad</span>
            <span>Precio unit.</span>
            <span className="text-right">Importe</span>
            <span />
          </div>

          {lineas?.map((l: any) => (
            <div
              key={l.id}
              className="grid sm:grid-cols-[1fr_6rem_9rem_9rem_auto] gap-2 px-3 py-2 items-center"
            >
              {editable ? (
                <>
                  <input name={`d_${l.id}`} defaultValue={l.descripcion} required className={campo} />
                  <input
                    name={`c_${l.id}`}
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={l.cantidad}
                    className={campo}
                    aria-label="Cantidad"
                  />
                  <input
                    name={`p_${l.id}`}
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={l.precio_unitario}
                    className={campo}
                    aria-label="Precio unitario"
                  />
                </>
              ) : (
                <>
                  <span>{l.descripcion}</span>
                  <span>{Number(l.cantidad)}</span>
                  <span>{moneda(l.precio_unitario)}</span>
                </>
              )}
              <span className="sm:text-right">{moneda(l.importe)}</span>
              {editable ? (
                <button
                  name="eliminar"
                  value={l.id}
                  formNoValidate
                  className="text-left text-danger hover:underline"
                >
                  Quitar
                </button>
              ) : (
                <span />
              )}
            </div>
          ))}

          {!lineas?.length && (
            <p className="px-3 py-3 text-muted-foreground">Esta factura no tiene líneas.</p>
          )}
        </div>

        {editable && (
          <fieldset className="grid rounded bg-card shadow-card p-3 sm:grid-cols-[1fr_6rem_9rem] gap-2 text-sm">
            <legend className="px-1 text-muted-foreground">Agregar línea</legend>
            <input name="nueva_descripcion" placeholder="Descripción" className={campo} />
            <input
              name="nueva_cantidad"
              type="number"
              step="0.01"
              min="0"
              defaultValue={1}
              className={campo}
              aria-label="Cantidad"
            />
            <input
              name="nuevo_precio"
              type="number"
              step="0.01"
              min="0"
              placeholder="Precio"
              className={campo}
              aria-label="Precio unitario"
            />
          </fieldset>
        )}

        <dl className="self-end grid grid-cols-[auto_auto] gap-x-6 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd className="text-right">{moneda(f.subtotal)}</dd>
          <dt className="text-muted-foreground">ITBIS ({Number(f.impuesto_pct)} %)</dt>
          <dd className="text-right">{moneda(f.impuesto)}</dd>
          <dt className="font-bold">Total</dt>
          <dd className="text-right font-bold">{moneda(f.total)}</dd>
        </dl>

        {editable && (
          <div>
            <button className="rounded border bg-card px-4 py-2 text-sm hover:bg-accent">
              Guardar cambios
            </button>
          </div>
        )}
      </form>

      {esAdmin && (
        <form action={asociarFactura} className="flex flex-col gap-3 rounded bg-card p-3 text-sm shadow-card">
          <input type="hidden" name="factura_id" value={f.id} />
          <p className="font-medium">Asociar a (opcional)</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1">
              Solicitud
              <SelectorVinculo nombre="solicitud_id" opciones={solicitudes} valor={f.solicitud_id} className={campo} />
            </label>
            <label className="flex flex-col gap-1">
              Cotización
              <SelectorVinculo nombre="cotizacion_id" opciones={cotizaciones} valor={f.cotizacion_id} className={campo} />
            </label>
            <label className="flex flex-col gap-1">
              Servicio
              <SelectorVinculo nombre="servicio_id" opciones={servicios} valor={servicioAsociado?.id ?? null} className={campo} />
            </label>
          </div>
          <div>
            <button className="cursor-pointer rounded border bg-card px-4 py-2 hover:bg-accent">Guardar asociaciones</button>
          </div>
        </form>
      )}

      {esAdmin && (f.estado === "borrador" || f.estado === "emitida") && (
        <form action={cambiarEstadoFactura} className="flex flex-wrap gap-3 text-sm">
          <input type="hidden" name="factura_id" value={f.id} />
          {f.estado === "borrador" && (
            <button
              name="estado"
              value="emitida"
              className="bg-primary text-primary-foreground rounded px-4 py-2"
            >
              Emitir factura
            </button>
          )}
          {f.estado === "emitida" && (
            <button
              name="estado"
              value="pagada"
              className="bg-primary text-primary-foreground rounded px-4 py-2"
            >
              Marcar como pagada
            </button>
          )}
          <button
            name="estado"
            value="anulada"
            className="rounded border border-danger bg-card px-4 py-2 text-danger hover:bg-danger/10"
          >
            Anular
          </button>
        </form>
      )}
    </>
  );
}

export default function FacturaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando factura...</p>}>
      <Detalle params={params} searchParams={searchParams} />
    </Suspense>
  );
}
