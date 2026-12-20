import Link from "next/link";
import { Suspense } from "react";
import {
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Receipt,
  SprayCan,
} from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { EstadoBadge, fechaCorta } from "@/lib/fumi";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { SmallBox } from "@/components/layout/small-box";

async function Contenido() {
  const { supabase, perfil, esEmpleado } = await requireSesion();
  const esAdmin = perfil.rol === "admin";
  const esCliente = perfil.rol === "cliente";

  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
  const [anio, mes] = hoy.split("-").map(Number);
  const inicioMes = `${anio}-${String(mes).padStart(2, "0")}-01`;
  const inicioSiguiente = mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, "0")}-01`;

  const conteo = (tabla: string, filtro: (q: any) => any) =>
    filtro(supabase.from(tabla).select("id", { count: "exact", head: true })).then((r: any) => (r.count ?? 0) as number);

  const [recientes, pendientes, cotizacionesEnviadas, evaluacionesAbiertas, facturasPorCobrar, serviciosEnCurso, visitas] =
    await Promise.all([
      supabase
        .from("solicitudes")
        .select("id, estado, descripcion, created_at, clientes(nombre), sedes(nombre)")
        .order("created_at", { ascending: false })
        .limit(5),
      conteo("solicitudes", (q) => q.eq("estado", "pendiente")),
      conteo("cotizaciones", (q) => q.eq("estado", "enviada")),
      esEmpleado ? conteo("evaluaciones", (q) => q.eq("completada", false)) : Promise.resolve(0),
      esAdmin ? conteo("facturas", (q) => q.eq("estado", "emitida")) : Promise.resolve(0),
      esEmpleado ? conteo("servicios", (q) => q.eq("estado", "en_curso")) : Promise.resolve(0),
      esEmpleado
        ? supabase
            .from("servicio_visitas")
            .select("id, servicio_id")
            .eq("estado", "realizada")
            .gte("fecha", inicioMes)
            .lt("fecha", inicioSiguiente)
        : Promise.resolve({ data: [] as any[] }),
    ]);

  const visitasMes = (visitas.data ?? []) as any[];
  const serviciosDelMes = new Set(visitasMes.map((v) => v.servicio_id)).size;
  const lista = (recientes.data ?? []) as any[];

  return (
    <>
      <ContentHeader titulo="Dashboard" subtitulo={`Bienvenido, ${perfil.nombre}`} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SmallBox valor={pendientes} titulo="Solicitudes pendientes" icono={ClipboardList} color="warning" href="/solicitudes" />
        {esEmpleado && (
          <SmallBox valor={evaluacionesAbiertas} titulo="Evaluaciones sin finalizar" icono={ClipboardCheck} color="info" href="/evaluaciones" />
        )}
        {(esAdmin || esCliente) && (
          <SmallBox
            valor={cotizacionesEnviadas}
            titulo={esCliente ? "Cotizaciones por responder" : "Cotizaciones enviadas"}
            icono={FileText}
            color="primary"
            href="/cotizaciones"
          />
        )}
        {esAdmin && (
          <SmallBox valor={facturasPorCobrar} titulo="Facturas emitidas sin pagar" icono={Receipt} color="secondary" href="/facturas" />
        )}
        {esEmpleado && (
          <>
            <SmallBox valor={serviciosEnCurso} titulo="Servicios en curso" icono={SprayCan} color="primary" href="/servicios" />
            <SmallBox valor={serviciosDelMes} titulo="Servicios del mes" icono={CalendarDays} color="info" href="/servicios" />
            <SmallBox valor={visitasMes.length} titulo="Visitas del mes" icono={CalendarCheck} color="success" href="/servicios" />
          </>
        )}
      </div>

      <Card titulo="Últimas solicitudes">
        <div className="divide-y">
          {lista.map((s) => (
            <Link
              key={s.id}
              href={`/solicitudes/${s.id}`}
              className="flex items-center justify-between gap-3 py-2 text-sm hover:bg-accent"
            >
              <span>
                #{s.id} · {esEmpleado ? `${s.clientes?.nombre} — ` : ""}
                {s.sedes?.nombre}
                <span className="block text-xs text-muted-foreground">
                  {fechaCorta(s.created_at)} · {s.descripcion}
                </span>
              </span>
              <EstadoBadge estado={s.estado} />
            </Link>
          ))}
          {!lista.length && (
            <p className="py-2 text-sm text-muted-foreground">No hay solicitudes todavía.</p>
          )}
        </div>
      </Card>
    </>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido />
    </Suspense>
  );
}
