import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, Moon, Users } from "lucide-react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { fechaCorta } from "@/lib/fumi";
import { uno, type Params } from "@/lib/listas";
import { MESES } from "@/lib/agenda/constantes";
import { aISO, diasEnMes, partes, sumarDias } from "@/lib/agenda/fechas";
import { hoyISO } from "@/lib/agenda/servidor";
import { PestanasAgenda } from "@/components/agenda/pestanas-agenda";
import { ContentHeader } from "@/components/layout/content-header";
import { SmallBox } from "@/components/layout/small-box";
import { TablaDatos, type Columna } from "@/components/layout/tabla";

const RUTA = "/agenda/turnos-noche";
const DIA_CORTE = 29;

const finPeriodo = (anio: number, mes: number) => aISO(anio, mes, Math.min(DIA_CORTE, diasEnMes(anio, mes)));
const anterior = (anio: number, mes: number) => (mes === 1 ? { y: anio - 1, m: 12 } : { y: anio, m: mes - 1 });
const siguiente = (anio: number, mes: number) => (mes === 12 ? { y: anio + 1, m: 1 } : { y: anio, m: mes + 1 });
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const { supabase, perfil } = await requireRol(...EMPLEADOS);
  const gestor = perfil.rol === "admin" || perfil.rol === "supervisor";

  // El período de nómina del mes M va desde el día siguiente al corte del mes anterior hasta el día 29 de M.
  const hoy = hoyISO();
  const [aHoy, mHoy, dHoy] = partes(hoy);
  const base = dHoy > DIA_CORTE ? siguiente(aHoy, mHoy) : { y: aHoy, m: mHoy };
  const yPedido = Number(uno(sp.y));
  const mPedido = Number(uno(sp.m));
  const anio = Number.isInteger(yPedido) && yPedido >= 2000 && yPedido <= 2100 ? yPedido : base.y;
  const mes = Number.isInteger(mPedido) && mPedido >= 1 && mPedido <= 12 ? mPedido : yPedido ? 1 : base.m;

  const ant = anterior(anio, mes);
  const desde = sumarDias(finPeriodo(ant.y, ant.m), 1);
  const hasta = finPeriodo(anio, mes);

  const { data, error } = await supabase.rpc("turnos_noche_periodo", { p_desde: desde, p_hasta: hasta });
  if (error) {
    console.error("[agenda/turnos-noche]", error.message);
    throw new Error("No se pudo cargar el reporte de turnos de noche.");
  }
  const filas = (data ?? []) as { perfil_id: string; nombre: string; turnos: number; fechas: string[] }[];
  const totalTurnos = filas.reduce((suma, f) => suma + Number(f.turnos), 0);

  const href = (p: { y: number; m: number }) => `${RUTA}?y=${p.y}&m=${p.m}`;

  const columnas: Columna<(typeof filas)[number]>[] = [
    { titulo: "Persona", clase: "font-medium", celda: (f) => f.nombre },
    { titulo: "Turnos de noche", derecha: true, clase: "whitespace-nowrap", celda: (f) => Number(f.turnos) },
    {
      titulo: "Fechas",
      desde: "sm",
      celda: (f) => (
        <span className="flex flex-wrap gap-1">
          {(f.fechas ?? []).map((d) => (
            <span key={d} className="whitespace-nowrap rounded bg-muted px-1.5 py-0.5 text-xs">
              {fechaCorta(d)}
            </span>
          ))}
        </span>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo="Agenda"
        subtitulo={`Turnos de noche realizados por persona. Corte de nómina: día ${DIA_CORTE}.`}
        migas={[{ texto: "Agenda", href: "/agenda" }, { texto: "Turnos de noche" }]}
      />
      <PestanasAgenda activa="turnos" />

      <nav aria-label="Período" className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Link href={href(ant)} aria-label="Período anterior" title="Período anterior" className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border bg-card hover:bg-accent">
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <Link href={href(siguiente(anio, mes))} aria-label="Período siguiente" title="Período siguiente" className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border bg-card hover:bg-accent">
            <ChevronRight className="h-4 w-4" />
          </Link>
          <Link href={RUTA} className="ml-1 cursor-pointer rounded border bg-card px-3 py-1.5 text-sm hover:bg-accent">
            Período actual
          </Link>
        </div>
        <div className="text-right">
          <h2 className="text-lg font-semibold">
            {capital(MESES[mes - 1])} de {anio}
          </h2>
          <p className="text-xs text-muted-foreground">
            Del {fechaCorta(desde)} al {fechaCorta(hasta)}
          </p>
        </div>
      </nav>

      <div className="grid grid-cols-2 gap-4">
        <SmallBox valor={totalTurnos} titulo="Turnos de noche" icono={Moon} color="info" />
        <SmallBox valor={filas.length} titulo={gestor ? "Personas" : "Persona"} icono={Users} color="primary" />
      </div>

      <TablaDatos
        columnas={columnas}
        filas={filas}
        clave={(f) => f.perfil_id}
        vacio="No hay turnos de noche realizados en este período."
        minAncho="28rem"
      />
      <p className="text-xs text-muted-foreground">
        Cuenta las visitas de noche marcadas como realizadas; el personal es el asignado al servicio.
        {!gestor && " Solo ves tus propios turnos."}
      </p>
    </>
  );
}

export default function TurnosNochePage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
