import { Suspense } from "react";
import { EMPLEADOS, fallo, requireRol } from "@/lib/auth";
import { cargarOpcionesSedes } from "@/lib/checklist-datos";
import { mesActual } from "@/lib/listas";
import { ContentHeader } from "@/components/layout/content-header";
import { ReporteForm } from "@/components/checklist/reporte-form";

async function Contenido() {
  const { supabase } = await requireRol(...EMPLEADOS);

  const [sedes, perfiles, receptores] = await Promise.all([
    cargarOpcionesSedes(supabase),
    supabase.from("perfiles").select("nombre, rol").neq("rol", "cliente").order("nombre"),
    supabase.rpc("receptores_historicos"),
  ]);
  if (perfiles.error) fallo("reporte-checklist/perfiles", perfiles.error);
  if (receptores.error) fallo("reporte-checklist/receptores", receptores.error);

  const personas = (roles: string[]) =>
    (perfiles.data ?? [])
      .filter((p) => roles.includes(p.rol as string))
      .map((p) => ({ valor: p.nombre as string, texto: p.nombre as string }));
  const mes = mesActual();

  return (
    <>
      <ContentHeader
        titulo="Nuevo resumen de check list"
        subtitulo="Reúne los check list finalizados de un cliente, por sedes y rango de fechas."
        migas={[{ texto: "Reportes", href: "/reportes" }, { texto: "Resumen de check list", href: "/reportes/checklist" }, { texto: "Nuevo" }]}
      />
      <ReporteForm
        sedes={sedes}
        supervisores={personas(["admin", "supervisor"])}
        aplicadores={personas(["admin", "supervisor", "tecnico"])}
        receptores={((receptores.data ?? []) as { nombre: string }[]).map((r) => ({ valor: r.nombre, texto: r.nombre }))}
        desde={mes.desde}
        hasta={mes.hasta}
      />
    </>
  );
}

export default function NuevoReporteChecklistPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido />
    </Suspense>
  );
}
