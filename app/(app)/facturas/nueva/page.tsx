import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { enteroPositivo, uno } from "@/lib/listas";
import { moneda } from "@/lib/fumi";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { SelectorVinculo } from "@/components/layout/selector-vinculo";
import { crearFactura } from "../acciones";

const campo = "border rounded px-3 py-2 bg-card w-full";

type Params = { error?: string; cotizacion?: string; solicitud?: string };

async function Formulario({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const { supabase } = await requireRol("admin");

  const cotizacionPrevia = enteroPositivo(uno(sp.cotizacion));
  const solicitudPrevia = enteroPositivo(uno(sp.solicitud));

  const [{ data: clientes }, { data: sedes }, { data: cotizaciones }, { data: solicitudes }] = await Promise.all([
    supabase.from("clientes").select("id, nombre").order("nombre"),
    supabase.from("sedes").select("id, nombre, cliente_id, clientes(nombre)").order("nombre"),
    supabase
      .from("cotizaciones")
      .select("id, numero, cliente_id, total, clientes(nombre)")
      .neq("estado", "anulada")
      .order("id", { ascending: false })
      .limit(100),
    supabase
      .from("solicitudes")
      .select("id, cliente_id, descripcion, clientes(nombre)")
      .order("id", { ascending: false })
      .limit(100),
  ]);

  const cotPrevia = cotizacionPrevia ? cotizaciones?.find((c: any) => c.id === cotizacionPrevia) : undefined;
  const solPrevia = solicitudPrevia ? solicitudes?.find((s: any) => s.id === solicitudPrevia) : undefined;
  const clientePrevio = (cotPrevia as any)?.cliente_id ?? (solPrevia as any)?.cliente_id ?? "";

  const opcionesCotizacion = (cotizaciones ?? []).map((c: any) => ({
    id: c.id,
    etiqueta: `${c.numero ?? `#${c.id}`} · ${c.clientes?.nombre} · ${moneda(c.total)}`,
  }));
  const opcionesSolicitud = (solicitudes ?? []).map((s: any) => ({
    id: s.id,
    etiqueta: `#${s.id} · ${s.clientes?.nombre} · ${String(s.descripcion ?? "").slice(0, 30)}`,
  }));

  if (!clientes?.length) {
    return <p className="rounded border border-warning bg-warning/10 p-3 text-sm">No hay clientes registrados. Primero crea un cliente.</p>;
  }

  return (
    <form action={crearFactura} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Cliente *
        <select name="cliente_id" required defaultValue={clientePrevio} className={campo}>
          <option value="" disabled>
            Elige un cliente
          </option>
          {clientes.map((c: any) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Sede (opcional; debe ser del cliente)
        <select name="sede_id" defaultValue="" className={campo}>
          <option value="">Sin sede</option>
          {(sedes ?? []).map((s: any) => (
            <option key={s.id} value={s.id}>
              {s.clientes?.nombre} — {s.nombre}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="grid gap-2 rounded border p-3 text-sm sm:grid-cols-[1fr_6rem_9rem]">
        <legend className="px-1 text-muted-foreground">Primera línea (opcional; las demás se agregan en el detalle)</legend>
        <input name="descripcion" placeholder="Descripción" className={campo} aria-label="Descripción" />
        <input name="cantidad" type="number" step="0.01" min="0" defaultValue={1} className={campo} aria-label="Cantidad" />
        <input name="precio" type="number" step="0.01" min="0" placeholder="Precio" className={campo} aria-label="Precio unitario" />
      </fieldset>

      <label className="flex flex-col gap-1 text-sm">
        Crear desde una cotización (opcional; copia sus líneas, debe ser del mismo cliente)
        <SelectorVinculo nombre="cotizacion_id" opciones={opcionesCotizacion} valor={cotPrevia?.id ?? null} className={campo} />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Asociar a una solicitud (opcional; debe ser del mismo cliente)
        <SelectorVinculo nombre="solicitud_id" opciones={opcionesSolicitud} valor={solPrevia?.id ?? null} className={campo} />
      </label>

      <button className="cursor-pointer self-start rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">
        Crear factura
      </button>
    </form>
  );
}

async function Aviso({ searchParams }: { searchParams: Promise<Params> }) {
  const { error } = await searchParams;
  return <AvisoError mensaje={error} />;
}

export default function NuevaFacturaPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <>
      <ContentHeader titulo="Nueva factura" migas={[{ texto: "Facturas", href: "/facturas" }, { texto: "Nueva" }]} />
      <Suspense fallback={null}>
        <Aviso searchParams={searchParams} />
      </Suspense>
      <Card>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
          <Formulario searchParams={searchParams} />
        </Suspense>
      </Card>
    </>
  );
}
