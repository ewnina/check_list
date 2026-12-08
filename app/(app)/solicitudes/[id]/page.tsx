import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getSesion, EstadoBadge, EstadoFacturaBadge, fechaCorta, moneda } from "@/lib/fumi";
import { iniciarEvaluacion } from "../acciones";
import { generarFactura } from "@/app/facturas/acciones";

async function Detalle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, esEmpleado } = await getSesion();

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

  return (
    <>
      <Link href="/solicitudes" className="text-sm hover:underline">← Volver</Link>

      <div className="flex justify-between items-start gap-3">
        <div>
          <h1 className="text-2xl font-bold">Solicitud #{s.id}</h1>
          <p className="text-muted-foreground">
            {s.clientes?.nombre} — {s.sedes?.nombre}
          </p>
        </div>
        <EstadoBadge estado={s.estado} />
      </div>

      <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 border rounded p-4 text-sm">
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

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Evaluación de áreas</h2>

        {evaluaciones?.map((e: any) => (
          <Link
            key={e.id}
            href={`/evaluaciones/${e.id}`}
            className="border rounded p-3 hover:bg-accent flex justify-between text-sm"
          >
            <span>
              Inspección del {fechaCorta(e.fecha)} · Team líder: {e.perfiles?.nombre ?? "—"}
            </span>
            <span>{e.completada ? "✅ Completada" : "✏️ En curso"}</span>
          </Link>
        ))}

        {esEmpleado && !evaluaciones?.length && (
          <form action={iniciarEvaluacion}>
            <input type="hidden" name="solicitud_id" value={s.id} />
            <button className="bg-primary text-primary-foreground rounded px-4 py-2 text-sm">
              Iniciar evaluación (checklist)
            </button>
          </form>
        )}

        {!esEmpleado && !evaluaciones?.length && (
          <p className="text-sm text-muted-foreground">
            Un técnico revisará tu solicitud y programará la inspección.
          </p>
        )}
      </section>

      {(esEmpleado || facturas?.length) && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Factura</h2>

          {facturas?.map((f: any) => (
            <Link
              key={f.id}
              href={`/facturas/${f.id}`}
              className="border rounded p-3 hover:bg-accent flex justify-between items-center text-sm"
            >
              <span>
                {f.numero ?? `#${f.id}`} · {fechaCorta(f.fecha)} · {moneda(f.total)}
              </span>
              <EstadoFacturaBadge estado={f.estado} />
            </Link>
          ))}

          {esEmpleado && s.estado === "evaluada" && !hayFacturaActiva && (
            <form action={generarFactura}>
              <input type="hidden" name="solicitud_id" value={s.id} />
              <button className="bg-primary text-primary-foreground rounded px-4 py-2 text-sm">
                Generar factura
              </button>
            </form>
          )}
        </section>
      )}
    </>
  );
}

export default function SolicitudPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Detalle params={params} />
    </Suspense>
  );
}
