import { Suspense } from "react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { cargarCatalogo } from "@/lib/checklist-datos";
import { uno, type Params } from "@/lib/listas";
import { ContentHeader } from "@/components/layout/content-header";
import { InspeccionForm } from "@/components/checklist/inspeccion-form";

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireRol(...EMPLEADOS);
  const { sedes, lideres, areas } = await cargarCatalogo(supabase);

  // Desde la agenda llegan las sedes programadas (?sedes=1,2,3): solo se aceptan las existentes y de un mismo cliente.
  // Desde una solicitud (?solicitud=ID) llegan su cliente y su sede.
  const solicitudPedida = Number(uno(sp.solicitud));
  const { data: solicitud } =
    Number.isInteger(solicitudPedida) && solicitudPedida > 0
      ? await supabase.from("solicitudes").select("id, sede_id").eq("id", solicitudPedida).maybeSingle()
      : { data: null };

  const pedidas = [...new Set(uno(sp.sedes).split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (!pedidas.length && solicitud?.sede_id) pedidas.push(solicitud.sede_id);
  const validas = pedidas.map((id) => sedes.find((s) => s.valor === id)).filter((s) => !!s);
  const clientePrevio = validas[0]?.clienteId ?? null;
  const sedeIds = validas.filter((s) => s.clienteId === clientePrevio).map((s) => s.valor as number);

  return (
    <>
      <ContentHeader
        titulo="Nuevo check list"
        subtitulo="Inspección de control de plagas"
        migas={[{ texto: "Check list", href: "/checklist" }, { texto: "Nuevo" }]}
      />
      <InspeccionForm
        inspeccionId={null}
        numero={null}
        fechaHora={null}
        solicitudId={solicitud?.id ?? null}
        sedes={sedes}
        lideres={lideres}
        firmaUrls={{ realizo: null, recibio: null }}
        inicial={{
          sede_ids: sedeIds,
          team_leader_id: lideres.some((l) => l.valor === user.id) ? user.id : null,
          areas,
          realizo: { nombre: "", ruta: null, at: null },
          recibio: { nombre: "", ruta: null, at: null },
        }}
      />
    </>
  );
}

export default function NuevoChecklistPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
