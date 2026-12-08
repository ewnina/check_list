import Link from "next/link";
import { Suspense } from "react";
import { getSesion, EstadoBadge, fechaCorta } from "@/lib/fumi";

async function Lista() {
  const { supabase, perfil, esEmpleado } = await getSesion();

  const { data: solicitudes } = await supabase
    .from("solicitudes")
    .select("id, descripcion, plagas, estado, created_at, clientes(nombre), sedes(nombre)")
    .order("created_at", { ascending: false });

  return (
    <>
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">Solicitudes de servicio</h1>
          <p className="text-sm text-muted-foreground">
            {perfil?.nombre} · {perfil?.rol ?? "sin perfil"}
          </p>
        </div>
        <Link
          href="/solicitudes/nueva"
          className="bg-primary text-primary-foreground rounded px-4 py-2 text-sm"
        >
          + Nueva solicitud
        </Link>
      </div>

      {!perfil && (
        <p className="text-sm bg-yellow-50 border border-yellow-200 rounded p-3">
          Tu usuario no tiene perfil. Ejecuta en Supabase el INSERT de perfiles.
        </p>
      )}

      <div className="flex flex-col gap-2">
        {solicitudes?.map((s: any) => (
          <Link
            key={s.id}
            href={`/solicitudes/${s.id}`}
            className="border rounded p-3 hover:bg-accent flex justify-between items-start gap-3"
          >
            <div className="flex flex-col gap-1">
              <span className="font-medium">
                #{s.id} · {esEmpleado ? `${s.clientes?.nombre} — ` : ""}
                {s.sedes?.nombre}
              </span>
              <span className="text-sm text-muted-foreground line-clamp-1">
                {s.descripcion}
              </span>
              <span className="text-xs text-muted-foreground">
                {fechaCorta(s.created_at)} {s.plagas ? `· ${s.plagas}` : ""}
              </span>
            </div>
            <EstadoBadge estado={s.estado} />
          </Link>
        ))}
        {solicitudes?.length === 0 && (
          <p className="text-sm text-muted-foreground">No hay solicitudes todavía.</p>
        )}
      </div>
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
