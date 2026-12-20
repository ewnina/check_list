import { Suspense } from "react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { cargarCatalogo } from "@/lib/checklist-datos";
import { ContentHeader } from "@/components/layout/content-header";
import { InspeccionForm } from "@/components/checklist/inspeccion-form";

async function Contenido() {
  const { supabase, user } = await requireRol(...EMPLEADOS);
  const { sedes, lideres, areas, areasSede } = await cargarCatalogo(supabase);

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
        sedes={sedes}
        lideres={lideres}
        areasSede={areasSede}
        firmaUrls={{ realizo: null, recibio: null }}
        inicial={{
          sede_id: null,
          team_leader_id: lideres.some((l) => l.valor === user.id) ? user.id : null,
          areas,
          realizo: { nombre: "", ruta: null, at: null },
          recibio: { nombre: "", ruta: null, at: null },
        }}
      />
    </>
  );
}

export default function NuevoChecklistPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido />
    </Suspense>
  );
}
