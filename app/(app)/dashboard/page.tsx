import Link from "next/link";
import { Suspense } from "react";
import {
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FileCheck,
  FileWarning,
  Receipt,
  SprayCan,
  Wallet,
} from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { DIAS_ALERTA_SIN_DOCUMENTO } from "@/lib/documentacion";
import { EstadoBadge, fechaCorta } from "@/lib/fumi";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { SmallBox } from "@/components/layout/small-box";

async function Contenido() {
  const { supabase, perfil, esEmpleado } = await requireSesion();

  const { data: solicitudes } = await supabase
    .from("solicitudes")
    .select("id, estado, descripcion, created_at, clientes(nombre), sedes(nombre)")
    .order("created_at", { ascending: false });

  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
  const [anio, mes] = hoy.split("-").map(Number);
  const inicioMes = `${anio}-${String(mes).padStart(2, "0")}-01`;
  const inicioSiguiente = mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, "0")}-01`;

  const { data: visitasMes } = await supabase
    .from("servicio_visitas")
    .select("id, servicio_id")
    .eq("estado", "realizada")
    .gte("fecha", inicioMes)
    .lt("fecha", inicioSiguiente);
  const serviciosDelMes = new Set((visitasMes ?? []).map((v: any) => v.servicio_id)).size;

  const gestor = perfil.rol === "admin" || perfil.rol === "supervisor";
  const [{ data: sinDocumentar }, { count: porFacturar }] = esEmpleado
    ? await Promise.all([
        supabase.from("servicios_por_documentar").select("dias"),
        supabase.from("visitas_por_facturar").select("*", { count: "exact", head: true }),
      ])
    : [{ data: null }, { count: 0 }];
  const vencidos = (sinDocumentar ?? []).filter((s: any) => Number(s.dias) > DIAS_ALERTA_SIN_DOCUMENTO).length;

  const lista = (solicitudes ?? []) as any[];
  const cuenta = (estado: string) => lista.filter((s) => s.estado === estado).length;

  return (
    <>
      <ContentHeader titulo="Dashboard" subtitulo={`Bienvenido, ${perfil.nombre}`} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SmallBox valor={cuenta("pendiente")} titulo="Pendientes" icono={ClipboardList} color="warning" href="/solicitudes" />
        <SmallBox valor={cuenta("en_evaluacion")} titulo="En evaluación" icono={ClipboardCheck} color="info" href="/solicitudes" />
        <SmallBox valor={cuenta("evaluada")} titulo="Evaluadas" icono={FileCheck} color="primary" href="/solicitudes" />
        <SmallBox valor={cuenta("facturada")} titulo="Facturadas" icono={Receipt} color="secondary" href="/solicitudes" />
        <SmallBox valor={cuenta("en_servicio")} titulo="En servicio" icono={SprayCan} color="primary" href="/solicitudes" />
        <SmallBox valor={cuenta("completada")} titulo="Completadas" icono={CheckCircle2} color="success" href="/solicitudes" />
        {esEmpleado && (
          <>
            <SmallBox valor={serviciosDelMes} titulo="Servicios del mes" icono={CalendarDays} color="info" href="/servicios" />
            <SmallBox valor={visitasMes?.length ?? 0} titulo="Visitas del mes" icono={CalendarCheck} color="success" href="/servicios" />
            <SmallBox
              valor={sinDocumentar?.length ?? 0}
              titulo={vencidos ? `Servicios sin documentar · ${vencidos} con alerta` : "Servicios sin documentar"}
              icono={FileWarning}
              color={vencidos ? "danger" : "warning"}
              href={gestor ? "/servicios/pendientes?seccion=servicios" : undefined}
            />
            <SmallBox
              valor={porFacturar ?? 0}
              titulo="Visitas por facturar"
              icono={Wallet}
              color="info"
              href={gestor ? "/servicios/pendientes?seccion=visitas" : undefined}
            />
          </>
        )}
      </div>

      <Card titulo="Últimas solicitudes">
        <div className="divide-y">
          {lista.slice(0, 5).map((s) => (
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
