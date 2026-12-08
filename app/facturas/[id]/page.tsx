import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getSesion, EstadoFacturaBadge, fechaCorta, moneda } from "@/lib/fumi";
import { guardarFactura, cambiarEstadoFactura } from "../acciones";

const campo = "border rounded px-3 py-2 bg-background w-full";

async function Detalle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, esEmpleado } = await getSesion();

  const { data: f } = await supabase
    .from("facturas")
    .select("*, solicitudes(id, clientes(nombre, rnc, direccion), sedes(nombre))")
    .eq("id", Number(id))
    .single();
  if (!f) notFound();

  const { data: lineas } = await supabase
    .from("factura_lineas")
    .select("id, descripcion, cantidad, precio_unitario, importe")
    .eq("factura_id", f.id)
    .order("id");

  const sol = f.solicitudes;
  const editable = esEmpleado && f.estado === "borrador";

  return (
    <>
      <Link href={`/solicitudes/${sol.id}`} className="text-sm hover:underline">
        ← Volver a la solicitud #{sol.id}
      </Link>

      <div className="flex justify-between items-start gap-3">
        <div>
          <h1 className="text-2xl font-bold">Factura {f.numero ?? `#${f.id}`}</h1>
          <p className="text-muted-foreground">
            {sol.clientes?.nombre}
            {sol.clientes?.rnc ? ` · RNC ${sol.clientes.rnc}` : ""} — {sol.sedes?.nombre}
          </p>
        </div>
        <EstadoFacturaBadge estado={f.estado} />
      </div>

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

        <div className="border rounded divide-y text-sm">
          <div className="hidden sm:grid grid-cols-[1fr_6rem_9rem_9rem_auto] gap-2 px-3 py-2 bg-muted font-semibold">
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
                  className="text-red-700 hover:underline text-left"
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
          <fieldset className="border rounded p-3 grid sm:grid-cols-[1fr_6rem_9rem] gap-2 text-sm">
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
            <button className="border rounded px-4 py-2 hover:bg-accent text-sm">
              Guardar cambios
            </button>
          </div>
        )}
      </form>

      {esEmpleado && (f.estado === "borrador" || f.estado === "emitida") && (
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
            className="border border-red-300 text-red-700 rounded px-4 py-2 hover:bg-red-50"
          >
            Anular
          </button>
        </form>
      )}
    </>
  );
}

export default function FacturaPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando factura...</p>}>
      <Detalle params={params} />
    </Suspense>
  );
}
