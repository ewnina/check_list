import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { enteroPositivo, uno, type Params } from "@/lib/listas";
import { EQUIPOS, TIPOS } from "@/lib/agenda/constantes";
import { cargarEventos, filtrarEventos } from "@/lib/agenda/consultas";
import { hoyISO } from "@/lib/agenda/servidor";
import type { EventoAgenda, TipoEvento } from "@/lib/agenda/tipos";
import { hrefAgenda } from "@/lib/agenda/url";
import { LeyendaTipos } from "@/components/agenda/leyenda-tipos";
import { MiniMes } from "@/components/agenda/mini-mes";
import { PestanasAgenda } from "@/components/agenda/pestanas-agenda";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const { supabase, perfil, esEmpleado } = await requireSesion();

  const hoy = hoyISO();
  const yPedido = Number(uno(sp.y));
  const anio = Number.isInteger(yPedido) && yPedido >= 2000 && yPedido <= 2100 ? yPedido : Number(hoy.slice(0, 4));

  const tipo = esEmpleado && uno(sp.tipo) in TIPOS ? uno(sp.tipo) : "";
  const equipo = esEmpleado && uno(sp.equipo) in EQUIPOS ? uno(sp.equipo) : "";
  const cliente = esEmpleado ? enteroPositivo(uno(sp.cliente)) : null;
  const conFiltros = !!(tipo || equipo || cliente);

  const [todos, { data: clientes }] = await Promise.all([
    cargarEventos(supabase, `${anio}-01-01`, `${anio}-12-31`, { esEmpleado, perfilId: perfil.id }),
    esEmpleado ? supabase.from("clientes").select("id, nombre").order("nombre") : Promise.resolve({ data: [] }),
  ]);
  const eventos = filtrarEventos(todos, { tipo, equipo, cliente });

  const porDia = new Map<string, EventoAgenda[]>();
  const porMes = new Array(12).fill(0) as number[];
  for (const e of eventos) {
    porDia.set(e.fecha, [...(porDia.get(e.fecha) ?? []), e]);
    porMes[Number(e.fecha.slice(5, 7)) - 1]++;
  }

  const base = { tipo, equipo, cliente };
  const tiposLeyenda: TipoEvento[] = esEmpleado ? ["visita", "reunion", "capacitacion", "mantenimiento", "checklist", "solicitud", "otro"] : ["visita"];
  const titulo = esEmpleado ? "Agenda" : "Mi calendario";
  const enlaceAnio = (y: number) => hrefAgenda({ ...base, y }, "/agenda/anio");

  return (
    <>
      <ContentHeader titulo={titulo} subtitulo="Vista anual." migas={[{ texto: titulo, href: "/agenda" }, { texto: "Año" }]} />
      {esEmpleado && <PestanasAgenda activa="anio" />}

      {esEmpleado && (
        <FiltrosLista
          ocultos={{ y: String(anio) }}
          selects={[
            { nombre: "tipo", etiqueta: "Tipo", valor: tipo, opciones: (Object.keys(TIPOS) as TipoEvento[]).map((t) => ({ valor: t, texto: TIPOS[t].texto })) },
            { nombre: "equipo", etiqueta: "Equipo", valor: equipo, opciones: Object.entries(EQUIPOS).map(([valor, texto]) => ({ valor, texto })) },
            { nombre: "cliente", etiqueta: "Cliente", valor: cliente ?? "", opciones: (clientes ?? []).map((c: any) => ({ valor: c.id, texto: c.nombre })) },
          ]}
          hayFiltros={conFiltros}
          limpiarHref={enlaceAnio(anio)}
        />
      )}

      <nav aria-label="Año" className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Link href={enlaceAnio(anio - 1)} aria-label="Año anterior" title="Año anterior" className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border bg-card hover:bg-accent">
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <Link href={enlaceAnio(anio + 1)} aria-label="Año siguiente" title="Año siguiente" className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border bg-card hover:bg-accent">
            <ChevronRight className="h-4 w-4" />
          </Link>
          <Link href={hrefAgenda(base, "/agenda/anio")} className="ml-1 cursor-pointer rounded border bg-card px-3 py-1.5 text-sm hover:bg-accent">
            Este año
          </Link>
        </div>
        <h2 className="text-lg font-semibold">{anio}</h2>
      </nav>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((mes) => (
          <MiniMes
            key={mes}
            anio={anio}
            mes={mes}
            hoy={hoy}
            eventosPorDia={porDia}
            total={porMes[mes - 1]}
            hrefMes={hrefAgenda({ ...base, y: anio, m: mes })}
            hrefDia={(fecha) => hrefAgenda({ ...base, y: anio, m: mes, d: fecha })}
          />
        ))}
      </div>
      <LeyendaTipos tipos={tiposLeyenda} />
    </>
  );
}

export default function AnioPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
