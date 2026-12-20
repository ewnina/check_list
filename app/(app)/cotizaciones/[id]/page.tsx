import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Download } from "lucide-react";
import { requireRol } from "@/lib/auth";
import { EstadoCotizacionBadge, fechaCorta, moneda } from "@/lib/fumi";
import { AvisoError } from "@/components/layout/aviso-error";
import { ContentHeader } from "@/components/layout/content-header";
import { SelectorVinculo } from "@/components/layout/selector-vinculo";
import { BotonVistaPrevia } from "@/components/layout/vista-previa";
import { candidatosVinculo } from "@/lib/vinculos";
import { asociarCotizacion, cambiarEstadoCotizacion, guardarCotizacion, responderCotizacion } from "../acciones";

const campo = "border rounded px-3 py-2 bg-card w-full";

function vencimiento(fecha: string, dias: number) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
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
  const { supabase, perfil } = await requireRol("admin", "cliente");
  const esAdmin = perfil.rol === "admin";

  const { data: c } = await supabase
    .from("cotizaciones")
    .select("*, clientes(nombre, rnc), sedes(nombre)")
    .eq("id", Number(id))
    .single();
  if (!c) notFound();

  const [{ data: lineas }, { data: facturas }, opcionesSolicitud, opcionesEvaluacion] = await Promise.all([
    supabase
      .from("cotizacion_lineas")
      .select("id, descripcion, cantidad, precio_unitario, importe")
      .eq("cotizacion_id", c.id)
      .order("id"),
    esAdmin
      ? supabase.from("facturas").select("id, numero, estado").eq("cotizacion_id", c.id).neq("estado", "anulada")
      : Promise.resolve({ data: [] as any[] }),
    esAdmin ? candidatosVinculo(supabase, "solicitudes", c.cliente_id) : Promise.resolve([]),
    esAdmin ? candidatosVinculo(supabase, "evaluaciones", c.cliente_id) : Promise.resolve([]),
  ]);

  const editable = esAdmin && c.estado === "borrador";
  const vence = vencimiento(c.fecha, Number(c.vigencia_dias));

  return (
    <>
      <ContentHeader
        titulo={`Cotización ${c.numero ?? `#${c.id}`}`}
        subtitulo={`${c.clientes?.nombre}${c.sedes?.nombre ? ` — ${c.sedes.nombre}` : ""}`}
        migas={[
          { texto: esAdmin ? "Cotizaciones" : "Mis cotizaciones", href: "/cotizaciones" },
          { texto: c.numero ?? `#${c.id}` },
        ]}
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/cotizaciones/${c.id}/pdf`}
              className="inline-flex items-center gap-1 rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:opacity-90"
            >
              <Download className="h-4 w-4" /> Descargar PDF
            </a>
            <BotonVistaPrevia href={`/cotizaciones/${c.id}/pdf`} />
            <EstadoCotizacionBadge estado={c.estado} />
          </div>
        }
      />

      <AvisoError mensaje={error} />

      {c.estado === "rechazada" && (
        <p className="rounded border border-danger bg-danger/10 p-3 text-sm">
          Cotización rechazada{c.respondida_at ? ` el ${fechaCorta(c.respondida_at)}` : ""}
          {c.motivo_rechazo ? `. Motivo: ${c.motivo_rechazo}` : "."}
        </p>
      )}
      {c.estado === "aprobada" && (
        <p className="rounded border border-success bg-success/10 p-3 text-sm">
          Cotización aprobada{c.respondida_at ? ` el ${fechaCorta(c.respondida_at)}` : ""}.
        </p>
      )}

      <form action={guardarCotizacion} className="flex flex-col gap-4">
        <input type="hidden" name="cotizacion_id" value={c.id} />

        <div className="flex flex-wrap items-start gap-6 text-sm">
          <label className="flex max-w-48 flex-col gap-1">
            Fecha
            {editable ? (
              <input type="date" name="fecha" defaultValue={c.fecha} className={campo} />
            ) : (
              <span>{fechaCorta(c.fecha)}</span>
            )}
          </label>
          <label className="flex max-w-48 flex-col gap-1">
            Vigencia (días)
            {editable ? (
              <input type="number" name="vigencia_dias" min="1" max="365" defaultValue={c.vigencia_dias} className={campo} />
            ) : (
              <span>
                {c.vigencia_dias} · hasta el {fechaCorta(vence)}
              </span>
            )}
          </label>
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
            <div key={l.id} className="grid items-center gap-2 px-3 py-2 sm:grid-cols-[1fr_6rem_9rem_9rem_auto]">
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
                <button name="eliminar" value={l.id} formNoValidate className="cursor-pointer text-left text-danger hover:underline">
                  Quitar
                </button>
              ) : (
                <span />
              )}
            </div>
          ))}

          {!lineas?.length && <p className="px-3 py-3 text-muted-foreground">Esta cotización no tiene líneas.</p>}
        </div>

        {editable && (
          <fieldset className="grid gap-2 rounded bg-card p-3 text-sm shadow-card sm:grid-cols-[1fr_6rem_9rem]">
            <legend className="px-1 text-muted-foreground">Agregar línea</legend>
            <input name="nueva_descripcion" placeholder="Descripción" className={campo} />
            <input name="nueva_cantidad" type="number" step="0.01" min="0" defaultValue={1} className={campo} aria-label="Cantidad" />
            <input name="nuevo_precio" type="number" step="0.01" min="0" placeholder="Precio" className={campo} aria-label="Precio unitario" />
          </fieldset>
        )}

        <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-1 self-end text-sm">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd className="text-right">{moneda(c.subtotal)}</dd>
          <dt className="text-muted-foreground">ITBIS ({Number(c.impuesto_pct)} %)</dt>
          <dd className="text-right">{moneda(c.impuesto)}</dd>
          <dt className="font-bold">Total</dt>
          <dd className="text-right font-bold">{moneda(c.total)}</dd>
        </dl>

        {editable ? (
          <>
            <label className="flex flex-col gap-1 text-sm">
              Notas y condiciones
              <textarea name="notas" rows={3} maxLength={2000} defaultValue={c.notas ?? ""} className={campo} />
            </label>
            <div>
              <button className="cursor-pointer rounded border bg-card px-4 py-2 text-sm hover:bg-accent">Guardar cambios</button>
            </div>
          </>
        ) : (
          c.notas && (
            <div className="rounded bg-card p-3 text-sm shadow-card">
              <p className="text-muted-foreground">Notas y condiciones</p>
              <p className="whitespace-pre-line">{c.notas}</p>
            </div>
          )
        )}
      </form>

      {esAdmin && (c.estado === "borrador" || c.estado === "enviada" || c.estado === "aprobada") && (
        <form action={cambiarEstadoCotizacion} className="flex flex-wrap items-center gap-3 text-sm">
          <input type="hidden" name="cotizacion_id" value={c.id} />
          {c.estado === "borrador" && (
            <button name="estado" value="enviada" className="cursor-pointer rounded bg-primary px-4 py-2 text-primary-foreground">
              Marcar como enviada al cliente
            </button>
          )}
          {c.estado === "enviada" && (
            <>
              <button name="estado" value="aprobada" className="cursor-pointer rounded bg-success px-4 py-2 text-success-foreground">
                Registrar aprobación
              </button>
              <input name="motivo" placeholder="Motivo del rechazo (opcional)" maxLength={500} className="rounded border bg-card px-3 py-2" />
              <button
                name="estado"
                value="rechazada"
                formNoValidate
                className="cursor-pointer rounded border border-danger bg-card px-4 py-2 text-danger hover:bg-danger/10"
              >
                Registrar rechazo
              </button>
            </>
          )}
          <button
            name="estado"
            value="anulada"
            formNoValidate
            className="cursor-pointer rounded border border-danger bg-card px-4 py-2 text-danger hover:bg-danger/10"
          >
            Anular
          </button>
        </form>
      )}

      {esAdmin && c.estado === "aprobada" && (
        <p className="text-sm">
          {facturas?.length ? (
            <>
              Factura generada:{" "}
              <Link href={`/facturas/${facturas[0].id}`} className="text-primary hover:underline">
                {facturas[0].numero ?? `#${facturas[0].id}`}
              </Link>
            </>
          ) : (
            <>
              <Link href={`/facturas/nueva?cotizacion=${c.id}`} className="text-primary hover:underline">
                Crear una factura desde esta cotización
              </Link>{" "}
              (opcional).
            </>
          )}
        </p>
      )}

      {esAdmin && (
        <form action={asociarCotizacion} className="flex flex-col gap-3 rounded bg-card p-4 text-sm shadow-card">
          <input type="hidden" name="cotizacion_id" value={c.id} />
          <p className="font-medium">Asociar a (opcional)</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              Solicitud
              <SelectorVinculo nombre="solicitud_id" opciones={opcionesSolicitud} valor={c.solicitud_id} className={campo} />
            </label>
            <label className="flex flex-col gap-1">
              Evaluación
              <SelectorVinculo nombre="evaluacion_id" opciones={opcionesEvaluacion} valor={c.evaluacion_id} className={campo} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button className="cursor-pointer rounded border bg-card px-4 py-2 hover:bg-accent">Guardar asociación</button>
            {c.solicitud_id && (
              <Link href={`/solicitudes/${c.solicitud_id}`} className="text-primary hover:underline">
                Ver solicitud #{c.solicitud_id}
              </Link>
            )}
            {c.evaluacion_id && (
              <Link href={`/evaluaciones/${c.evaluacion_id}`} className="text-primary hover:underline">
                Ver evaluación #{c.evaluacion_id}
              </Link>
            )}
          </div>
        </form>
      )}

      {!esAdmin && c.estado === "enviada" && (
        <form action={responderCotizacion} className="flex flex-col gap-3 rounded bg-card p-4 text-sm shadow-card">
          <input type="hidden" name="cotizacion_id" value={c.id} />
          <p className="font-medium">¿Aceptas esta cotización?</p>
          <label className="flex flex-col gap-1">
            Motivo (solo si la rechazas)
            <input name="motivo" maxLength={500} className={campo} />
          </label>
          <div className="flex flex-wrap gap-3">
            <button name="respuesta" value="aprobar" className="cursor-pointer rounded bg-success px-4 py-2 text-success-foreground">
              Aprobar cotización
            </button>
            <button
              name="respuesta"
              value="rechazar"
              className="cursor-pointer rounded border border-danger bg-card px-4 py-2 text-danger hover:bg-danger/10"
            >
              Rechazar
            </button>
          </div>
        </form>
      )}
    </>
  );
}

export default function CotizacionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando cotización...</p>}>
      <Detalle params={params} searchParams={searchParams} />
    </Suspense>
  );
}
