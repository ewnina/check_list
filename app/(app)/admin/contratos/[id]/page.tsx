import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { ESTADOS_CONTRATO, estadoContrato, mesAnio } from "@/lib/contratos";
import { EstadoBadge, EstadoServicioBadge, fechaCorta } from "@/lib/fumi";
import { uno, type Params } from "@/lib/listas";
import { hoyISO } from "@/lib/agenda/servidor";
import { FormularioContrato, valoresDeParams, type ValoresContrato } from "@/components/contratos/formulario-contrato";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { abrirServicioMes, guardarContrato, nuevaEvaluacionContrato } from "../acciones";

const campo = "w-full rounded border bg-card px-3 py-2";

async function Contenido({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Params> }) {
  const { id } = await params;
  const sp = await searchParams;
  const contratoId = Number(id);
  if (!Number.isInteger(contratoId) || contratoId <= 0) notFound();
  const { supabase, perfil } = await requireRol("admin", "supervisor");
  const esAdmin = perfil.rol === "admin";

  const { data: c } = await supabase.from("contratos").select("*, clientes(nombre)").eq("id", contratoId).maybeSingle();
  if (!c) notFound();

  const [{ data: sedes }, { data: servicios }, { data: solicitudes }] = await Promise.all([
    supabase.from("sedes").select("id, nombre, cliente_id").eq("cliente_id", c.cliente_id).order("nombre"),
    supabase
      .from("servicios")
      .select("id, estado, periodo, sedes(nombre)")
      .eq("contrato_id", c.id)
      .order("periodo", { ascending: false })
      .limit(36),
    supabase
      .from("solicitudes")
      .select("id, estado, created_at, sedes(nombre)")
      .eq("contrato_id", c.id)
      .order("id", { ascending: false })
      .limit(20),
  ]);

  const hoy = hoyISO();
  const estado = estadoContrato(c, hoy);
  const vigente = estado === "vigente";
  const sedeFija = c.sede_id as number | null;
  const mesActual = hoy.slice(0, 7);

  const deBd: ValoresContrato = {
    cliente_id: String(c.cliente_id),
    sede_id: c.sede_id ? String(c.sede_id) : "",
    nombre: c.nombre,
    vigente_desde: c.vigente_desde,
    vigente_hasta: c.vigente_hasta ?? "",
    indefinido: !c.vigente_hasta,
    modalidad_cobro: c.modalidad_cobro,
    tarifa: String(c.tarifa),
    impuesto_pct: String(c.impuesto_pct),
    ciclo_facturacion: c.ciclo_facturacion,
    dia_corte: c.dia_corte ? String(c.dia_corte) : "",
    activo: c.activo,
    notas: c.notas ?? "",
  };
  const valores = uno(sp.devuelto) ? { ...valoresDeParams(sp), cliente_id: String(c.cliente_id) } : deBd;
  const estadoVisual = ESTADOS_CONTRATO[estado];

  return (
    <>
      <ContentHeader
        titulo={c.nombre}
        subtitulo={(c.clientes as any)?.nombre}
        migas={[{ texto: "Contratos", href: "/admin/contratos" }, { texto: `#${c.id}` }]}
        acciones={<span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${estadoVisual.color}`}>{estadoVisual.texto}</span>}
      />

      <AvisoError mensaje={uno(sp.error)} />
      {uno(sp.guardado) && <p className="rounded border border-success bg-success/10 p-3 text-sm">Contrato guardado.</p>}

      <Card titulo="Datos del contrato">
        <FormularioContrato
          accion={guardarContrato}
          etiquetaBoton="Guardar cambios"
          valores={valores}
          clientes={[{ id: c.cliente_id, nombre: (c.clientes as any)?.nombre ?? "" }]}
          sedes={(sedes ?? []) as any[]}
          clienteFijo
          contratoId={c.id}
          soloLectura={!esAdmin}
        />
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card titulo="Nueva evaluación">
          {vigente ? (
            <form action={nuevaEvaluacionContrato} className="flex flex-col gap-3 text-sm">
              <input type="hidden" name="contrato_id" value={c.id} />
              <p className="text-muted-foreground">
                Crea una solicitud de este contrato y abre su checklist. No lleva cotización ni factura.
              </p>
              {!sedeFija && (
                <label className="flex flex-col gap-1">
                  Sede a evaluar
                  <select name="sede_id" required className={campo} defaultValue="">
                    <option value="">— Elige la sede —</option>
                    {sedes?.map((s: any) => (
                      <option key={s.id} value={s.id}>{s.nombre}</option>
                    ))}
                  </select>
                </label>
              )}
              <div>
                <button className="cursor-pointer rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">
                  Nueva evaluación
                </button>
              </div>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">El contrato no está vigente.</p>
          )}
        </Card>

        <Card titulo="Abrir servicio del mes">
          {estado === "inactivo" ? (
            <p className="text-sm text-muted-foreground">El contrato está inactivo.</p>
          ) : (
            <form action={abrirServicioMes} className="flex flex-col gap-3 text-sm">
              <input type="hidden" name="contrato_id" value={c.id} />
              <p className="text-muted-foreground">
                Crea (o abre, si ya existe) el servicio del mes. Las visitas programadas y realizadas del mes viven dentro de él.
              </p>
              <label className="flex flex-col gap-1">
                Mes
                <input type="month" name="periodo" required defaultValue={mesActual} className={campo} />
              </label>
              {!sedeFija && (
                <label className="flex flex-col gap-1">
                  Sede
                  <select name="sede_id" required className={campo} defaultValue="">
                    <option value="">— Elige la sede —</option>
                    {sedes?.map((s: any) => (
                      <option key={s.id} value={s.id}>{s.nombre}</option>
                    ))}
                  </select>
                </label>
              )}
              <div>
                <button className="cursor-pointer rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">
                  Abrir servicio del mes
                </button>
              </div>
            </form>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card titulo="Servicios del contrato">
          {!servicios?.length ? (
            <p className="text-sm text-muted-foreground">Todavía no hay servicios de este contrato.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {servicios.map((s: any) => (
                <li key={s.id}>
                  <Link href={`/servicios/${s.id}`} className="flex items-center justify-between gap-2 rounded border p-2 hover:bg-accent">
                    <span>
                      {mesAnio(s.periodo)} · {s.sedes?.nombre ?? "Sin sede"} · Servicio #{s.id}
                    </span>
                    <EstadoServicioBadge estado={s.estado} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card titulo="Evaluaciones del contrato">
          {!solicitudes?.length ? (
            <p className="text-sm text-muted-foreground">Todavía no hay evaluaciones de este contrato.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {solicitudes.map((s: any) => (
                <li key={s.id}>
                  <Link href={`/solicitudes/${s.id}`} className="flex items-center justify-between gap-2 rounded border p-2 hover:bg-accent">
                    <span>
                      Solicitud #{s.id} · {fechaCorta(s.created_at)} · {s.sedes?.nombre ?? "Sin sede"}
                    </span>
                    <EstadoBadge estado={s.estado} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

export default function ContratoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido params={params} searchParams={searchParams} />
    </Suspense>
  );
}
