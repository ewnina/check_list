import { Suspense } from "react";
import { Trash2 } from "lucide-react";
import { requireRol } from "@/lib/auth";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import {
  actualizarItem,
  crearItem,
  crearTipoArea,
  eliminarItem,
  eliminarTipoArea,
  renombrarTipoArea,
} from "./acciones";

const campo = "border rounded px-3 py-2 bg-card w-full";
const botonSec = "rounded border bg-card px-3 py-2 text-sm hover:bg-accent";

async function Catalogo() {
  const { supabase } = await requireRol("admin");

  const { data: tipos } = await supabase
    .from("tipos_area")
    .select("id, nombre, checklist_items(id, descripcion, orden), areas(id)")
    .order("id");

  return (
    <>
      <ContentHeader
        titulo="Catálogo de checklist"
        subtitulo="Cada tipo de área define qué ítems se evalúan (Ok / No / N/A) en la inspección."
        migas={[{ texto: "Administración" }, { texto: "Catálogo de checklist" }]}
      />

      <p className="rounded border border-warning bg-warning/10 p-3 text-sm">
        Los cambios en la descripción de un ítem también se ven en las inspecciones nuevas; las ya realizadas conservan el texto con que se hicieron. Para
        ítems que ya no aplican, es mejor crear uno nuevo que reescribir el existente.
      </p>

      <Card titulo="Nuevo tipo de área">
        <form action={crearTipoArea} className="flex gap-2 text-sm">
          <input name="nombre" required placeholder="Ej: Lavandería" className={campo} aria-label="Nombre del tipo" />
          <button className="rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">Crear</button>
        </form>
      </Card>

      {tipos?.map((t: any) => {
        const items = [...(t.checklist_items ?? [])].sort(
          (a: any, b: any) => (a.orden ?? 0) - (b.orden ?? 0) || a.id - b.id,
        );
        const enUso = (t.areas?.length ?? 0) > 0;
        return (
          <Card
            key={t.id}
            titulo={`${t.nombre} · ${items.length} ${items.length === 1 ? "ítem" : "ítems"}`}
            acciones={
              <div className="flex items-center gap-2">
                {(enUso || items.length > 0) && (
                  <span className="text-xs text-muted-foreground">
                    {items.length > 0
                      ? "Borra primero sus ítems"
                      : `Tiene ${t.areas.length} ${t.areas.length === 1 ? "área registrada" : "áreas registradas"} en las sedes (Clientes y sedes)`}
                  </span>
                )}
              <form action={eliminarTipoArea} title={enUso ? "Tiene áreas registradas" : "Eliminar tipo"}>
                <input type="hidden" name="tipo_area_id" value={t.id} />
                <button
                  disabled={enUso || items.length > 0}
                  className="text-danger hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label={`Eliminar tipo ${t.nombre}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </form>
              </div>
            }
          >
            <div className="flex flex-col gap-4 text-sm">
              <form action={renombrarTipoArea} className="flex gap-2">
                <input type="hidden" name="tipo_area_id" value={t.id} />
                <input name="nombre" required defaultValue={t.nombre} className={campo} aria-label="Nombre del tipo" />
                <button className={botonSec}>Renombrar</button>
              </form>

              <div className="flex flex-col gap-2">
                {items.map((i: any) => (
                  <div key={i.id} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <form action={actualizarItem} className="flex flex-1 gap-2">
                      <input type="hidden" name="item_id" value={i.id} />
                      <input
                        name="orden"
                        type="number"
                        min="0"
                        defaultValue={i.orden ?? 0}
                        className="w-16 rounded border bg-card px-2 py-2"
                        aria-label="Orden"
                      />
                      <input name="descripcion" required defaultValue={i.descripcion} className={campo} aria-label="Descripción" />
                      <button className={botonSec}>Guardar</button>
                    </form>
                    <form action={eliminarItem}>
                      <input type="hidden" name="item_id" value={i.id} />
                      <button className="text-danger hover:underline" aria-label="Eliminar ítem" title="Eliminar ítem">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </form>
                  </div>
                ))}
                {!items.length && <p className="text-muted-foreground">Este tipo aún no tiene ítems.</p>}
              </div>

              <form action={crearItem} className="flex gap-2 rounded bg-muted p-3">
                <input type="hidden" name="tipo_area_id" value={t.id} />
                <input name="descripcion" required placeholder="Nuevo ítem (ej: Superficies limpias)" className={campo} />
                <button className="rounded bg-primary px-3 py-2 text-primary-foreground hover:opacity-90">+ Ítem</button>
              </form>
            </div>
          </Card>
        );
      })}
    </>
  );
}

export default function ChecklistPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Catalogo />
    </Suspense>
  );
}
