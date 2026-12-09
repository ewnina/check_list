import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Trash2 } from "lucide-react";
import { requireRol } from "@/lib/auth";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import {
  actualizarCliente,
  actualizarSede,
  actualizarUbicacionArea,
  crearArea,
  crearSede,
  eliminarArea,
  eliminarSede,
} from "../acciones";
import { FormCliente } from "../form-cliente";

const campo = "border rounded px-3 py-2 bg-card w-full";
const botonSec = "rounded border bg-card px-3 py-2 text-sm hover:bg-accent";

async function Detalle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const clienteId = Number(id);
  if (!Number.isInteger(clienteId)) notFound();
  const { supabase } = await requireRol("admin");

  const { data: cliente } = await supabase
    .from("clientes")
    .select("id, nombre, rnc, contacto, telefono, email, direccion, requiere_ncf, tipo_ncf")
    .eq("id", clienteId)
    .single();
  if (!cliente) notFound();

  const [{ data: sedes }, { data: tipos }] = await Promise.all([
    supabase
      .from("sedes")
      .select("id, nombre, direccion, areas(id, nombre, ubicacion, tipo_area_id, tipos_area(nombre))")
      .eq("cliente_id", clienteId)
      .order("nombre"),
    supabase.from("tipos_area").select("id, nombre").order("id"),
  ]);

  return (
    <>
      <ContentHeader
        titulo={cliente.nombre}
        migas={[{ texto: "Clientes y sedes", href: "/admin/clientes" }, { texto: cliente.nombre }]}
      />

      <Card titulo="Datos del cliente">
        <FormCliente cliente={cliente} accion={actualizarCliente} etiquetaBoton="Guardar cambios" />
      </Card>

      <Card titulo={`Sedes (${sedes?.length ?? 0})`}>
        <div className="flex flex-col gap-5">
          {sedes?.map((s: any) => (
            <div key={s.id} className="flex flex-col gap-3 rounded border p-3">
              <form action={actualizarSede} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <input type="hidden" name="cliente_id" value={cliente.id} />
                <input type="hidden" name="sede_id" value={s.id} />
                <input name="nombre" required defaultValue={s.nombre} className={campo} aria-label="Nombre de la sede" />
                <input
                  name="direccion"
                  defaultValue={s.direccion ?? ""}
                  placeholder="Dirección"
                  className={campo}
                  aria-label="Dirección"
                />
                <button className={botonSec}>Guardar</button>
              </form>

              <div className="flex flex-col gap-1 text-sm">
                <p className="text-muted-foreground">Áreas ({s.areas?.length ?? 0})</p>
                {s.areas?.map((a: any) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-1">
                    <span>
                      {a.nombre} <span className="text-xs text-muted-foreground">· {a.tipos_area?.nombre}</span>
                    </span>
                    <div className="flex items-center gap-3">
                      <form action={actualizarUbicacionArea} className="flex items-center gap-1">
                        <input type="hidden" name="cliente_id" value={cliente.id} />
                        <input type="hidden" name="area_id" value={a.id} />
                        <select name="ubicacion" defaultValue={a.ubicacion} className="rounded border bg-card px-2 py-1 text-xs" aria-label={`Ubicación de ${a.nombre}`}>
                          <option value="interior">Interior</option>
                          <option value="exterior">Exterior</option>
                        </select>
                        <button className="cursor-pointer text-xs text-primary hover:underline">Guardar</button>
                      </form>
                      <form action={eliminarArea}>
                        <input type="hidden" name="cliente_id" value={cliente.id} />
                        <input type="hidden" name="area_id" value={a.id} />
                        <button className="cursor-pointer text-danger hover:underline" aria-label={`Eliminar área ${a.nombre}`}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </form>
                    </div>
                  </div>
                ))}
              </div>

              <form action={crearArea} className="grid gap-2 text-sm sm:grid-cols-[1fr_1.4fr_auto_auto]">
                <input type="hidden" name="cliente_id" value={cliente.id} />
                <input type="hidden" name="sede_id" value={s.id} />
                <select name="tipo_area_id" className={campo} aria-label="Tipo de área">
                  {tipos?.map((t: any) => (
                    <option key={t.id} value={t.id}>{t.nombre}</option>
                  ))}
                </select>
                <input name="nombre" required placeholder="Nombre del área (ej: Cocina principal)" className={campo} />
                <select name="ubicacion" className={campo} aria-label="Ubicación" defaultValue="interior">
                  <option value="interior">Interior</option>
                  <option value="exterior">Exterior</option>
                </select>
                <button className={botonSec}>+ Área</button>
              </form>

              <form action={eliminarSede} className="self-start">
                <input type="hidden" name="cliente_id" value={cliente.id} />
                <input type="hidden" name="sede_id" value={s.id} />
                <button className="text-sm text-danger hover:underline">Eliminar sede</button>
              </form>
            </div>
          ))}

          {!sedes?.length && (
            <p className="text-sm text-muted-foreground">Este cliente aún no tiene sedes.</p>
          )}

          <form action={crearSede} className="grid gap-2 rounded bg-muted p-3 text-sm sm:grid-cols-[1fr_1fr_auto]">
            <input type="hidden" name="cliente_id" value={cliente.id} />
            <input name="nombre" required placeholder="Nueva sede (ej: Campamento Taino)" className={campo} />
            <input name="direccion" placeholder="Dirección" className={campo} />
            <button className="rounded bg-primary px-3 py-2 text-primary-foreground hover:opacity-90">
              + Sede
            </button>
          </form>
        </div>
      </Card>
    </>
  );
}

export default function ClientePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Detalle params={params} />
    </Suspense>
  );
}
