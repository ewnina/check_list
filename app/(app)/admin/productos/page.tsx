import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { METODOS } from "@/lib/productos";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { actualizarProducto, cambiarEstadoProducto, crearProducto } from "./acciones";

const campo = "border rounded px-3 py-2 bg-card w-full";
const botonSec = "rounded border bg-card px-3 py-2 text-sm hover:bg-accent";
const rejilla = "grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-[1.4fr_1.4fr_1fr_1fr_1fr_auto]";

function Campos({ p }: { p?: any }) {
  return (
    <>
      <input name="nombre" required maxLength={80} defaultValue={p?.nombre} placeholder="Producto *" className={campo} aria-label="Producto" />
      <input name="ingrediente_activo" maxLength={120} defaultValue={p?.ingrediente_activo ?? ""} placeholder="Ingrediente activo" className={campo} aria-label="Ingrediente activo" />
      <input name="dosis_sugerida" maxLength={60} defaultValue={p?.dosis_sugerida ?? ""} placeholder="Dosis sugerida" className={campo} aria-label="Dosis sugerida" />
      <select name="metodo" defaultValue={p?.metodo ?? ""} className={campo} aria-label="Método">
        <option value="">Método</option>
        {METODOS.map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
      <input name="registro_sanitario" maxLength={60} defaultValue={p?.registro_sanitario ?? ""} placeholder="Registro sanitario" className={campo} aria-label="Registro sanitario" />
    </>
  );
}

async function Contenido({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase } = await requireRol("admin");

  const { data: productos } = await supabase
    .from("productos")
    .select("id, nombre, ingrediente_activo, dosis_sugerida, metodo, registro_sanitario, activo")
    .order("activo", { ascending: false })
    .order("nombre");

  const activos = productos?.filter((p: any) => p.activo).length ?? 0;

  return (
    <>
      <ContentHeader
        titulo="Catálogo de productos"
        subtitulo="Productos que se aplican en las visitas. Al elegir uno del catálogo se completan el ingrediente activo, la dosis y el método."
        migas={[{ texto: "Administración" }, { texto: "Catálogo de productos" }]}
      />

      <AvisoError mensaje={error} />

      <Card titulo="Nuevo producto">
        <form action={crearProducto} className={rejilla}>
          <Campos />
          <button className="rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">Agregar</button>
        </form>
      </Card>

      <Card titulo={`Productos (${activos} activos de ${productos?.length ?? 0})`}>
        <p className="mb-3 text-xs text-muted-foreground">
          Las aplicaciones ya registradas guardan el nombre y la dosis como texto: editar un producto no las modifica.
          Para retirarlo de las listas, desactívalo. Verifica la dosis y el registro sanitario con la etiqueta del fabricante.
        </p>
        <div className="flex flex-col gap-3">
          {productos?.map((p: any) => (
            <div key={p.id} className={`flex flex-col gap-2 lg:flex-row lg:items-center ${p.activo ? "" : "opacity-60"}`}>
              <form action={actualizarProducto} className={`${rejilla} flex-1`}>
                <input type="hidden" name="producto_id" value={p.id} />
                <Campos p={p} />
                <button className={botonSec}>Guardar</button>
              </form>
              <form action={cambiarEstadoProducto}>
                <input type="hidden" name="producto_id" value={p.id} />
                <input type="hidden" name="activo" value={p.activo ? "0" : "1"} />
                <button className="text-sm text-primary hover:underline">{p.activo ? "Desactivar" : "Activar"}</button>
              </form>
            </div>
          ))}
          {!productos?.length && (
            <p className="text-sm text-muted-foreground">
              Aún no hay productos. Si acabas de crear el módulo, ejecuta <code>migracion_productos.sql</code> en Supabase.
            </p>
          )}
        </div>
      </Card>
    </>
  );
}

export default function ProductosPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
