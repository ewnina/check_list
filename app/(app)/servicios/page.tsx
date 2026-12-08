import Link from "next/link";
import { Suspense } from "react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { EstadoServicioBadge, fechaCorta } from "@/lib/fumi";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";

async function Lista() {
  const { supabase } = await requireRol(...EMPLEADOS);

  const { data: servicios } = await supabase
    .from("servicios")
    .select(
      "id, estado, frecuencia, created_at, sedes(nombre), facturas(numero, solicitudes(id, clientes(nombre))), servicio_visitas(fecha)",
    )
    .order("id", { ascending: false });

  return (
    <>
      <ContentHeader
        titulo="Servicios"
        subtitulo="Para iniciar un servicio, emite la factura de la solicitud y usa el botón «Iniciar servicio»."
        migas={[{ texto: "Servicios" }]}
      />
      <Card>
        <div className="divide-y">
          {servicios?.map((s: any) => {
            const fechas = (s.servicio_visitas ?? []).map((v: any) => v.fecha).sort();
            return (
              <Link
                key={s.id}
                href={`/servicios/${s.id}`}
                className="flex items-start justify-between gap-3 py-3 text-sm hover:bg-accent"
              >
                <span className="flex flex-col gap-1">
                  <span className="font-medium">
                    Servicio #{s.id} · {s.facturas?.solicitudes?.clientes?.nombre} — {s.sedes?.nombre}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Factura {s.facturas?.numero ?? "—"} · Solicitud #{s.facturas?.solicitudes?.id} ·{" "}
                    {fechas.length
                      ? `${fechas.length} ${fechas.length === 1 ? "visita" : "visitas"}, última ${fechaCorta(fechas[fechas.length - 1])}`
                      : "Sin visitas"}
                  </span>
                </span>
                <EstadoServicioBadge estado={s.estado} />
              </Link>
            );
          })}
          {!servicios?.length && (
            <p className="py-2 text-sm text-muted-foreground">No hay servicios todavía.</p>
          )}
        </div>
      </Card>
    </>
  );
}

export default function ServiciosPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista />
    </Suspense>
  );
}
