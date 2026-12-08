import Link from "next/link";
import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { EstadoFacturaBadge, fechaCorta, moneda } from "@/lib/fumi";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";

async function Lista() {
  const { supabase, perfil } = await requireRol("admin", "cliente");

  const { data: facturas } = await supabase
    .from("facturas")
    .select("id, numero, fecha, total, estado, solicitudes(id, clientes(nombre), sedes(nombre))")
    .order("id", { ascending: false });

  return (
    <>
      <ContentHeader
        titulo={perfil.rol === "cliente" ? "Mis facturas" : "Facturas"}
        migas={[{ texto: "Facturas" }]}
      />
      <Card>
        <div className="divide-y">
          {facturas?.map((f: any) => (
            <Link
              key={f.id}
              href={`/facturas/${f.id}`}
              className="flex items-start justify-between gap-3 py-3 text-sm hover:bg-accent"
            >
              <span className="flex flex-col gap-1">
                <span className="font-medium">
                  {f.numero ?? `#${f.id}`} · {f.solicitudes?.clientes?.nombre} — {f.solicitudes?.sedes?.nombre}
                </span>
                <span className="text-xs text-muted-foreground">
                  {fechaCorta(f.fecha)} · {moneda(f.total)} · Solicitud #{f.solicitudes?.id}
                </span>
              </span>
              <EstadoFacturaBadge estado={f.estado} />
            </Link>
          ))}
          {!facturas?.length && (
            <p className="py-2 text-sm text-muted-foreground">No hay facturas todavía.</p>
          )}
        </div>
      </Card>
    </>
  );
}

export default function FacturasPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista />
    </Suspense>
  );
}
