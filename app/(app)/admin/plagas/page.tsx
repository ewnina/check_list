import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { actualizarPlaga, cambiarEstadoPlaga, crearPlaga } from "./acciones";

const campo = "border rounded px-3 py-2 bg-card w-full";
const botonSec = "rounded border bg-card px-3 py-2 text-sm hover:bg-accent";

async function Contenido({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase } = await requireRol("admin");

  const { data: plagas } = await supabase
    .from("plagas")
    .select("id, nombre, descripcion, activa")
    .order("activa", { ascending: false })
    .order("nombre");

  const activas = plagas?.filter((p: any) => p.activa).length ?? 0;

  return (
    <>
      <ContentHeader
        titulo="Catálogo de plagas"
        subtitulo="Las plagas activas se ofrecen al crear una solicitud y al registrar productos aplicados."
        migas={[{ texto: "Administración" }, { texto: "Catálogo de plagas" }]}
      />

      <AvisoError mensaje={error} />

      <Card titulo="Nueva plaga">
        <form action={crearPlaga} className="grid gap-2 text-sm sm:grid-cols-[1fr_2fr_auto]">
          <input name="nombre" required maxLength={60} placeholder="Nombre (ej: Cucarachas)" className={campo} aria-label="Nombre" />
          <input name="descripcion" placeholder="Descripción (opcional)" className={campo} aria-label="Descripción" />
          <button className="rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">Agregar</button>
        </form>
      </Card>

      <Card titulo={`Plagas (${activas} activas de ${plagas?.length ?? 0})`}>
        <p className="mb-3 text-xs text-muted-foreground">
          Renombrar una plaga no cambia las solicitudes ni aplicaciones ya registradas, que guardan el nombre como texto.
          Para retirar una plaga de las listas, desactívala.
        </p>
        <div className="flex flex-col gap-2">
          {plagas?.map((p: any) => (
            <div key={p.id} className={`flex flex-col gap-2 sm:flex-row sm:items-center ${p.activa ? "" : "opacity-60"}`}>
              <form action={actualizarPlaga} className="grid flex-1 gap-2 text-sm sm:grid-cols-[1fr_2fr_auto]">
                <input type="hidden" name="plaga_id" value={p.id} />
                <input name="nombre" required maxLength={60} defaultValue={p.nombre} className={campo} aria-label="Nombre" />
                <input name="descripcion" defaultValue={p.descripcion ?? ""} placeholder="Descripción" className={campo} aria-label="Descripción" />
                <button className={botonSec}>Guardar</button>
              </form>
              <form action={cambiarEstadoPlaga}>
                <input type="hidden" name="plaga_id" value={p.id} />
                <input type="hidden" name="activa" value={p.activa ? "0" : "1"} />
                <button className="text-sm text-primary hover:underline">{p.activa ? "Desactivar" : "Activar"}</button>
              </form>
            </div>
          ))}
          {!plagas?.length && (
            <p className="text-sm text-muted-foreground">
              No hay plagas. Si acabas de crear el módulo, ejecuta <code>migracion_plagas.sql</code> en Supabase.
            </p>
          )}
        </div>
      </Card>
    </>
  );
}

export default function PlagasPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
