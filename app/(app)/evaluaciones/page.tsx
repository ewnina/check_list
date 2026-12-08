import Link from "next/link";
import { Suspense } from "react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { fechaCorta } from "@/lib/fumi";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";

async function Lista() {
  const { supabase } = await requireRol(...EMPLEADOS);

  const { data: evaluaciones } = await supabase
    .from("evaluaciones")
    .select("id, fecha, completada, perfiles(nombre), solicitudes(id, clientes(nombre), sedes(nombre))")
    .order("fecha", { ascending: false });

  return (
    <>
      <ContentHeader titulo="Evaluaciones" migas={[{ texto: "Evaluaciones" }]} />
      <Card>
        <div className="divide-y">
          {evaluaciones?.map((e: any) => (
            <Link
              key={e.id}
              href={`/evaluaciones/${e.id}`}
              className="flex items-start justify-between gap-3 py-3 text-sm hover:bg-accent"
            >
              <span className="flex flex-col gap-1">
                <span className="font-medium">
                  Solicitud #{e.solicitudes?.id} · {e.solicitudes?.clientes?.nombre} — {e.solicitudes?.sedes?.nombre}
                </span>
                <span className="text-xs text-muted-foreground">
                  {fechaCorta(e.fecha)} · Team líder: {e.perfiles?.nombre ?? "—"}
                </span>
              </span>
              <span
                className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${
                  e.completada ? "bg-success text-success-foreground" : "bg-info text-info-foreground"
                }`}
              >
                {e.completada ? "Completada" : "En curso"}
              </span>
            </Link>
          ))}
          {!evaluaciones?.length && (
            <p className="py-2 text-sm text-muted-foreground">No hay evaluaciones todavía.</p>
          )}
        </div>
      </Card>
    </>
  );
}

export default function EvaluacionesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista />
    </Suspense>
  );
}
