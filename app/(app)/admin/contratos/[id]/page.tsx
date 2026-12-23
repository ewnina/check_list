import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { ESTADOS_CONTRATO, estadoContrato, mesAnio } from "@/lib/contratos";
import { EstadoServicioBadge, fechaCorta } from "@/lib/fumi";
import { uno, type Params } from "@/lib/listas";
import { hoyISO } from "@/lib/agenda/servidor";
import { FormularioContrato, valoresDeParams, type ValoresContrato } from "@/components/contratos/formulario-contrato";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { BotonEliminar } from "@/components/layout/boton-eliminar";
import { abrirServicioMes, eliminarContrato, guardarContrato } from "../acciones";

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

  const [{ data: sedes }, { data: servicios }, { data: inspecciones }] = await Promise.all([
    supabase.from("sedes").select("id, nombre, cliente_id").eq("cliente_id", c.cliente_id).order("nombre"),
    supabase
      .from("servicios")
      .select("id, estado, periodo, sedes(nombre)")
      .eq("contrato_id", c.id)
      .order("periodo", { ascending: false })
      .limit(36),
    supabase
      .from("inspecciones")
      .select("id, numero, estado, fecha_hora, sedes!sede_id(nombre)")
      .eq("cliente_id", c.cliente_id)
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
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            <span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${estadoVisual.color}`}>{estadoVisual.texto}</span>
            {esAdmin && (
              <BotonEliminar
                accion={eliminarContrato}
                campo="contrato_id"
                id={c.id}
                titulo={`Eliminar el contrato ${c.nombre}`}
                confirmacion={`¿Eliminar el contrato "${c.nombre}"?

Esta acción no se puede deshacer. Si ya tiene servicios, facturas o solicitudes no se podrá eliminar.`}
                conTexto
              />
            )}
          </div>
        }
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
        <Card titulo="Nueva inspección">
          {vigente ? (
            <div className="flex flex-col gap-3 text-sm">
              <p className="text-muted-foreground">
                Abre el check list de inspección con el cliente{sedeFija ? " y la sede" : ""} de este contrato. No lleva cotización ni factura.
              </p>
              <div>
                <Link
                  href={`/checklist/nuevo?cliente=${c.cliente_id}${sedeFija ? `&sede=${sedeFija}` : ""}`}
                  className="inline-block cursor-pointer rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90"
                >
                  Nueva inspección
                </Link>
              </div>
            </div>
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

        <Card titulo="Inspecciones del cliente">
          {!inspecciones?.length ? (
            <p className="text-sm text-muted-foreground">Todavía no hay inspecciones de este cliente.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {inspecciones.map((i: any) => (
                <li key={i.id}>
                  <Link href={`/checklist/${i.id}`} className="flex items-center justify-between gap-2 rounded border p-2 hover:bg-accent">
                    <span>
                      {i.numero ?? `#${i.id}`} · {fechaCorta(i.fecha_hora)} · {i.sedes?.nombre ?? "Sin sede"}
                    </span>
                    <span>{i.estado === "finalizada" ? "Finalizada" : "Borrador"}</span>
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
