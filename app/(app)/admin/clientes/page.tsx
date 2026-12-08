import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { requireRol } from "@/lib/auth";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";

async function Lista() {
  const { supabase } = await requireRol("admin");

  const { data: clientes } = await supabase
    .from("clientes")
    .select("id, nombre, rnc, contacto, telefono, sedes(id)")
    .order("nombre");

  return (
    <>
      <ContentHeader
        titulo="Clientes y sedes"
        migas={[{ texto: "Administración" }, { texto: "Clientes y sedes" }]}
        acciones={
          <Link
            href="/admin/clientes/nuevo"
            className="inline-flex items-center gap-1 rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Nuevo cliente
          </Link>
        }
      />

      <Card>
        <div className="divide-y">
          {clientes?.map((c: any) => (
            <Link
              key={c.id}
              href={`/admin/clientes/${c.id}`}
              className="flex items-start justify-between gap-3 py-3 text-sm hover:bg-accent"
            >
              <span className="flex flex-col gap-1">
                <span className="font-medium">{c.nombre}</span>
                <span className="text-xs text-muted-foreground">
                  {c.rnc ? `RNC ${c.rnc} · ` : ""}
                  {c.contacto ?? "Sin contacto"}
                  {c.telefono ? ` · ${c.telefono}` : ""}
                </span>
              </span>
              <span className="whitespace-nowrap text-xs text-muted-foreground">
                {c.sedes?.length ?? 0} {c.sedes?.length === 1 ? "sede" : "sedes"}
              </span>
            </Link>
          ))}
          {!clientes?.length && (
            <p className="py-2 text-sm text-muted-foreground">No hay clientes todavía.</p>
          )}
        </div>
      </Card>
    </>
  );
}

export default function ClientesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista />
    </Suspense>
  );
}
