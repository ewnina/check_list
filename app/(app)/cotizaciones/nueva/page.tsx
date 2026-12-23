import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { enteroPositivo, uno } from "@/lib/listas";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { SelectorVinculo } from "@/components/layout/selector-vinculo";
import { fechaCorta } from "@/lib/fumi";
import { crearCotizacion } from "../acciones";

const campo = "border rounded px-3 py-2 bg-card w-full";

type Params = { error?: string; solicitud?: string; inspeccion?: string };

async function Formulario({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const { supabase } = await requireRol("admin");

  const solicitudPrevia = enteroPositivo(uno(sp.solicitud));
  const inspeccionPrevia = enteroPositivo(uno(sp.inspeccion));

  const [{ data: clientes }, { data: solicitudes }, { data: inspecciones }] = await Promise.all([
    supabase.from("clientes").select("id, nombre, sedes(id, nombre)").order("nombre"),
    supabase
      .from("solicitudes")
      .select("id, cliente_id, sede_id, descripcion, clientes(nombre), sedes(nombre)")
      .order("id", { ascending: false })
      .limit(100),
    supabase
      .from("inspecciones")
      .select("id, numero, cliente_id, sede_id, fecha_hora, clientes(nombre), sedes!sede_id(nombre)")
      .order("id", { ascending: false })
      .limit(100),
  ]);

  if (!clientes?.length) {
    return <p className="rounded border border-warning bg-warning/10 p-3 text-sm">No hay clientes registrados. Primero crea un cliente en Clientes y sedes.</p>;
  }

  const inspeccion = inspeccionPrevia ? inspecciones?.find((e: any) => e.id === inspeccionPrevia) : undefined;
  const solicitud = solicitudPrevia ? solicitudes?.find((s: any) => s.id === solicitudPrevia) : undefined;
  const origen: { cliente_id: number; sede_id: number | null } | undefined = inspeccion ?? solicitud;
  const destinoPrevio = origen ? `${origen.cliente_id}:${origen.sede_id ?? ""}` : "";

  const opcionesSolicitud = (solicitudes ?? []).map((s: any) => ({
    id: s.id,
    etiqueta: `#${s.id} · ${s.clientes?.nombre} — ${s.sedes?.nombre ?? "sin sede"} · ${String(s.descripcion ?? "").slice(0, 30)}`,
  }));
  const opcionesInspeccion = (inspecciones ?? []).map((e: any) => ({
    id: e.id,
    etiqueta: `${e.numero ?? `Inspección #${e.id}`} · ${e.clientes?.nombre} — ${e.sedes?.nombre ?? "sin sede"} · ${fechaCorta(e.fecha_hora)}`,
  }));

  return (
    <form action={crearCotizacion} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Cliente y sede *
        <select name="destino" required defaultValue={destinoPrevio} className={campo}>
          <option value="" disabled>
            Elige un cliente o sede
          </option>
          {clientes.map((c: any) => (
            <optgroup key={c.id} label={c.nombre}>
              <option value={`${c.id}:`}>{c.nombre} (sin sede específica)</option>
              {(c.sedes ?? []).map((s: any) => (
                <option key={s.id} value={`${c.id}:${s.id}`}>
                  {c.nombre} — {s.nombre}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Asociar a una solicitud (opcional; debe ser del mismo cliente)
        <SelectorVinculo nombre="solicitud_id" opciones={opcionesSolicitud} valor={solicitud?.id ?? null} className={campo} />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Asociar a una inspección (opcional; debe ser del mismo cliente)
        <SelectorVinculo nombre="inspeccion_id" opciones={opcionesInspeccion} valor={inspeccion?.id ?? null} className={campo} />
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="lineas_por_area" defaultChecked={!!inspeccion} />
        Si hay inspección, crear una línea por cada sección que aplica (precios en 0)
      </label>

      <p className="text-sm text-muted-foreground">Las líneas y los precios se agregan en el detalle de la cotización.</p>

      <button className="cursor-pointer self-start rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">
        Crear cotización
      </button>
    </form>
  );
}

async function Aviso({ searchParams }: { searchParams: Promise<Params> }) {
  const { error } = await searchParams;
  return <AvisoError mensaje={error} />;
}

export default function NuevaCotizacionPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <>
      <ContentHeader
        titulo="Nueva cotización"
        migas={[{ texto: "Cotizaciones", href: "/cotizaciones" }, { texto: "Nueva" }]}
      />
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
