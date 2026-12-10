import Link from "next/link";
import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { CICLOS, MODALIDADES } from "@/lib/contratos";
import { fechaCorta, moneda } from "@/lib/fumi";
import { enteroPositivo, uno, type Params } from "@/lib/listas";
import { esFechaValida } from "@/lib/agenda/fechas";
import { hoyISO } from "@/lib/agenda/servidor";
import { lineasDeContrato, periodoPorDefecto, totalesDe } from "@/lib/facturacion";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { TablaDatos, type Columna } from "@/components/layout/tabla";
import { generarFacturaContrato } from "../acciones";

const campo = "w-full rounded border bg-card px-3 py-2";

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const { supabase } = await requireRol("admin");
  const hoy = hoyISO();

  const { data: contratos } = await supabase
    .from("contratos")
    .select("id, nombre, activo, clientes(nombre)")
    .order("activo", { ascending: false })
    .order("nombre");

  const contratoId = enteroPositivo(uno(sp.contrato));
  const { data: contrato } = contratoId
    ? await supabase
        .from("contratos")
        .select("id, nombre, modalidad_cobro, tarifa, impuesto_pct, ciclo_facturacion, dia_corte, activo, clientes(nombre), sedes(nombre)")
        .eq("id", contratoId)
        .maybeSingle()
    : { data: null };

  const sugerido = contrato ? periodoPorDefecto(contrato, hoy) : { desde: "", hasta: "" };
  const desde = esFechaValida(uno(sp.desde)) ? uno(sp.desde) : sugerido.desde;
  const hasta = esFechaValida(uno(sp.hasta)) ? uno(sp.hasta) : sugerido.hasta;
  const rangoValido = !!desde && !!hasta && hasta >= desde;

  let visitas: any[] = [];
  let cruces: any[] = [];
  if (contrato && rangoValido) {
    const [v, c] = await Promise.all([
      supabase
        .from("visitas_por_facturar")
        .select("*")
        .eq("contrato_id", contrato.id)
        .gte("fecha", desde)
        .lte("fecha", hasta)
        .order("fecha")
        .limit(500),
      supabase
        .from("facturas")
        .select("id, numero, periodo_desde, periodo_hasta, estado")
        .eq("contrato_id", contrato.id)
        .neq("estado", "anulada")
        .lte("periodo_desde", hasta)
        .gte("periodo_hasta", desde),
    ]);
    if (v.error || c.error) {
      console.error("[facturas/mensual]", v.error?.message ?? c.error?.message);
      throw new Error("No se pudieron cargar las visitas por facturar.");
    }
    visitas = v.data ?? [];
    cruces = c.data ?? [];
  }

  const lineas = contrato
    ? lineasDeContrato(contrato.modalidad_cobro, Number(contrato.tarifa), visitas.map((v) => ({ fecha: v.fecha, sede: v.sede })), desde, hasta)
    : [];
  const totales = contrato ? totalesDe(lineas, Number(contrato.impuesto_pct)) : null;
  const sinVisitas = !visitas.length;
  const puedeGenerar = !!contrato && rangoValido && (contrato.modalidad_cobro === "cuota_fija" || !sinVisitas);

  const columnas: Columna<any>[] = [
    {
      titulo: "Incluir",
      celda: (v) => (
        <input type="checkbox" name="visitas" value={v.visita_id} defaultChecked aria-label={`Incluir la visita del ${fechaCorta(v.fecha)}`} />
      ),
    },
    { titulo: "Fecha", clase: "whitespace-nowrap", celda: (v) => fechaCorta(v.fecha) },
    { titulo: "Turno", desde: "sm", celda: (v) => (v.turno === "noche" ? "Noche" : "Día") },
    { titulo: "Sede", celda: (v) => v.sede ?? "—" },
    {
      titulo: "Servicio",
      desde: "sm",
      celda: (v) => (
        <Link href={`/servicios/${v.servicio_id}`} className="text-primary hover:underline">
          #{v.servicio_id}
        </Link>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo="Facturación frecuencia"
        subtitulo="Facturas de contratos: mensual o bajo demanda, sin cotización."
        migas={[{ texto: "Facturas", href: "/facturas" }, { texto: "Frecuencia" }]}
      />
      <AvisoError mensaje={uno(sp.error)} />

      <Card titulo="Contrato y período">
        <form method="get" className="flex flex-wrap items-end gap-3 text-sm">
          <label className="flex min-w-56 flex-[2] flex-col gap-1">
            Contrato
            <select name="contrato" defaultValue={contratoId ?? ""} className={campo}>
              <option value="">— Elige un contrato —</option>
              {(contratos ?? []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.clientes?.nombre} — {c.nombre}
                  {c.activo ? "" : " (inactivo)"}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-36 flex-1 flex-col gap-1">
            Desde
            <input type="date" name="desde" defaultValue={contrato ? desde : ""} className={campo} />
          </label>
          <label className="flex min-w-36 flex-1 flex-col gap-1">
            Hasta
            <input type="date" name="hasta" defaultValue={contrato ? hasta : ""} className={campo} />
          </label>
          <button className="cursor-pointer rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">Ver visitas</button>
        </form>
        {contrato && (
          <p className="mt-3 text-xs text-muted-foreground">
            Período sugerido según el ciclo ({CICLOS[contrato.ciclo_facturacion]}
            {contrato.dia_corte ? `, corte el día ${contrato.dia_corte}` : ", fin de mes"}). Puedes cambiar las fechas.
          </p>
        )}
      </Card>

      {contrato && !rangoValido && (
        <p className="rounded border border-warning bg-warning/10 p-3 text-sm">Elige un rango de fechas válido para ver las visitas.</p>
      )}

      {contrato && rangoValido && (
        <>
          {!!cruces.length && (
            <p className="rounded border border-warning bg-warning/10 p-3 text-sm">
              El rango se cruza con{" "}
              {cruces.map((c: any, i: number) => (
                <span key={c.id}>
                  {i > 0 && ", "}
                  <Link href={`/facturas/${c.id}`} className="text-primary hover:underline">
                    {c.numero ?? `#${c.id}`}
                  </Link>{" "}
                  ({fechaCorta(c.periodo_desde)} al {fechaCorta(c.periodo_hasta)})
                </span>
              ))}
              . Revisa que no estés facturando dos veces el mismo período.
            </p>
          )}

          {contrato.modalidad_cobro === "cuota_fija" && sinVisitas && (
            <p className="rounded border border-warning bg-warning/10 p-3 text-sm">
              No hay visitas realizadas por facturar en este rango. La cuota fija se puede facturar de todos modos.
            </p>
          )}
          {contrato.modalidad_cobro !== "cuota_fija" && sinVisitas && (
            <p className="rounded border bg-card p-3 text-sm text-muted-foreground">No hay visitas realizadas por facturar en este rango.</p>
          )}

          <form action={generarFacturaContrato} className="flex flex-col gap-4">
            <input type="hidden" name="contrato_id" value={contrato.id} />
            <input type="hidden" name="desde" value={desde} />
            <input type="hidden" name="hasta" value={hasta} />

            <Card
              titulo={`${(contrato.clientes as any)?.nombre} — ${contrato.nombre}`}
              acciones={<span className="text-xs text-muted-foreground">{MODALIDADES[contrato.modalidad_cobro]}</span>}
            >
              <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Período</dt>
                  <dd>
                    {fechaCorta(desde)} al {fechaCorta(hasta)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Sede</dt>
                  <dd>{(contrato.sedes as any)?.nombre ?? "Todas las sedes"}</dd>
                </div>
              </dl>
            </Card>

            {!sinVisitas && (
              <TablaDatos columnas={columnas} filas={visitas} clave={(v: any) => v.visita_id} vacio="" minAncho="26rem" />
            )}

            {totales && (
              <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-1 self-end text-sm">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="text-right">{moneda(totales.subtotal)}</dd>
                <dt className="text-muted-foreground">ITBIS ({Number(contrato.impuesto_pct)} %)</dt>
                <dd className="text-right">{moneda(totales.impuesto)}</dd>
                <dt className="font-bold">Total</dt>
                <dd className="text-right font-bold">{moneda(totales.total)}</dd>
              </dl>
            )}
            {contrato.modalidad_cobro === "manual" && (
              <p className="text-xs text-muted-foreground">Modalidad manual: las líneas se crean en cero y completas los precios en el borrador.</p>
            )}
            {contrato.modalidad_cobro === "por_visita" && (
              <p className="text-xs text-muted-foreground">
                El total se muestra con todas las visitas; al generar se calcula con las que dejes marcadas.
              </p>
            )}

            {!!cruces.length && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirmar_cruce" />
                Confirmo que quiero facturar de todos modos
              </label>
            )}

            <div>
              <button
                disabled={!puedeGenerar}
                className="cursor-pointer rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Generar factura borrador
              </button>
            </div>
          </form>
        </>
      )}
    </>
  );
}

export default function FacturacionMensualPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
