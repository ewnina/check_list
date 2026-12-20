import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { enteroPositivo, uno } from "@/lib/listas";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { SelectorVinculo } from "@/components/layout/selector-vinculo";
import { crearServicioIndependiente } from "../acciones";

const campo = "border rounded px-3 py-2 bg-card w-full";

async function Formulario({ searchParams }: { searchParams: Promise<{ error?: string; solicitud?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireRol("admin", "supervisor");

  const solicitudPrevia = enteroPositivo(uno(sp.solicitud));

  const [{ data: sedes }, { data: solicitudes }, { data: facturas }] = await Promise.all([
    supabase.from("sedes").select("id, nombre, cliente_id, clientes(nombre)").order("nombre"),
    supabase
      .from("solicitudes")
      .select("id, sede_id, descripcion, clientes(nombre), sedes(nombre)")
      .order("id", { ascending: false })
      .limit(100),
    supabase
      .from("facturas")
      .select("id, numero, fecha, clientes(nombre)")
      .neq("estado", "anulada")
      .order("id", { ascending: false })
      .limit(100),
  ]);

  if (!sedes?.length) {
    return <p className="rounded border border-warning bg-warning/10 p-3 text-sm">No hay sedes registradas. Primero crea un cliente y sus sedes.</p>;
  }

  const previa = solicitudPrevia ? solicitudes?.find((s: any) => s.id === solicitudPrevia) : undefined;
  const opcionesSolicitud = (solicitudes ?? []).map((s: any) => ({
    id: s.id,
    etiqueta: `#${s.id} · ${s.clientes?.nombre} — ${s.sedes?.nombre} · ${String(s.descripcion ?? "").slice(0, 30)}`,
  }));
  const opcionesFactura = (facturas ?? []).map((f: any) => ({
    id: f.id,
    etiqueta: `${f.numero ?? `#${f.id}`} · ${f.clientes?.nombre}`,
  }));

  return (
    <form action={crearServicioIndependiente} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Cliente y sede *
        <select name="sede_id" required defaultValue={previa?.sede_id ?? ""} className={campo}>
          <option value="" disabled>
            Elige una sede
          </option>
          {sedes.map((s: any) => (
            <option key={s.id} value={s.id}>
              {s.clientes?.nombre} — {s.nombre}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Frecuencia
        <input name="frecuencia" placeholder="Única, Semanal, Mensual..." className={campo} />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Asociar a una solicitud (opcional; debe ser del mismo cliente)
        <SelectorVinculo nombre="solicitud_id" opciones={opcionesSolicitud} valor={previa?.id ?? null} className={campo} />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Asociar a una factura (opcional; debe ser del mismo cliente)
        <SelectorVinculo nombre="factura_id" opciones={opcionesFactura} className={campo} />
      </label>

      <button className="cursor-pointer self-start rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">
        Crear servicio
      </button>
    </form>
  );
}

async function Aviso({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <AvisoError mensaje={error} />;
}

export default function NuevoServicioPage({ searchParams }: { searchParams: Promise<{ error?: string; solicitud?: string }> }) {
  return (
    <>
      <ContentHeader titulo="Nuevo servicio" migas={[{ texto: "Servicios", href: "/servicios" }, { texto: "Nuevo" }]} />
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
