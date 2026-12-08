import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { EstadoBadge, fechaCorta } from "@/lib/fumi";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";

async function Lista() {
  const { supabase, esEmpleado } = await requireSesion();

  const { data: solicitudes } = await supabase
    .from("solicitudes")
    .select("id, descripcion, plagas, estado, created_at, clientes(nombre), sedes(nombre)")
    .order("created_at", { ascending: false });

  return (
    <>
      <ContentHeader
        titulo={esEmpleado ? "Solicitudes de servicio" : "Mis solicitudes"}
        migas={[{ texto: "Solicitudes" }]}
        acciones={
          <Link
            href="/solicitudes/nueva"
            className="inline-flex items-center gap-1 rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Nueva solicitud
          </Link>
        }
      />

      <Card>
        <div className="divide-y">
          {solicitudes?.map((s: any) => (
            <Link
              key={s.id}
              href={`/solicitudes/${s.id}`}
              className="flex items-start justify-between gap-3 py-3 hover:bg-accent"
            >
              <div className="flex flex-col gap-1">
                <span className="font-medium">
                  #{s.id} · {esEmpleado ? `${s.clientes?.nombre} — ` : ""}
                  {s.sedes?.nombre}
                </span>
                <span className="line-clamp-1 text-sm text-muted-foreground">{s.descripcion}</span>
                <span className="text-xs text-muted-foreground">
                  {fechaCorta(s.created_at)} {s.plagas ? `· ${s.plagas}` : ""}
                </span>
              </div>
              <EstadoBadge estado={s.estado} />
            </Link>
          ))}
          {solicitudes?.length === 0 && (
            <p className="py-2 text-sm text-muted-foreground">No hay solicitudes todavía.</p>
          )}
        </div>
      </Card>
    </>
  );
}

export default function SolicitudesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista />
    </Suspense>
  );
}
