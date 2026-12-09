import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Eye } from "lucide-react";
import { requireRol } from "@/lib/auth";
import { ESTADOS_FACTURA, EstadoFacturaBadge, fechaCorta } from "@/lib/fumi";
import { TIPOS_NCF, etiquetaNcf } from "@/lib/ncf";
import {
  hayFiltros as hayFiltrosDe,
  hrefLista,
  leerBase,
  mensajeVacio,
  rangoFilas,
  uno,
  type Params,
} from "@/lib/listas";
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { TablaDatos, type Columna } from "@/components/layout/tabla";
import { cambiarEstadoSecuencia, crearSecuencia } from "./acciones";

const RUTA = "/admin/ncf";
const campo = "border rounded px-3 py-2 bg-card w-full";

function estadoSecuencia(s: any, hoy: string) {
  if (!s.activa) return { texto: "Inactiva", color: "bg-muted text-foreground" };
  if (s.vence < hoy) return { texto: "Vencida", color: "bg-danger text-danger-foreground" };
  if (s.siguiente > s.hasta) return { texto: "Agotada", color: "bg-danger text-danger-foreground" };
  return { texto: "Vigente", color: "bg-success text-success-foreground" };
}

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const error = uno(sp.error);
  const b = leerBase(sp, true);
  const estado = uno(sp.estado) in ESTADOS_FACTURA ? uno(sp.estado) : "";
  const { supabase } = await requireRol("admin");
  const filas = rangoFilas(b);

  let consulta = supabase
    .from("facturas")
    .select("id, numero, ncf, fecha, estado, total, solicitudes(clientes(nombre))", { count: "exact" })
    .not("ncf", "is", null)
    .order("ncf", { ascending: false })
    .range(filas.desde, filas.hasta);
  if (estado) consulta = consulta.eq("estado", estado);
  if (b.desde) consulta = consulta.gte("fecha", b.desde);
  if (b.hasta) consulta = consulta.lte("fecha", b.hasta);
  if (b.q) consulta = consulta.or(`ncf.ilike.%${b.q}%,numero.ilike.%${b.q}%`);

  const [{ data: secuencias }, { data: emitidos, count, error: errorEmitidos }] = await Promise.all([
    supabase.from("ncf_secuencias").select("*").order("tipo").order("desde"),
    consulta,
  ]);

  const href = (n: number) => hrefLista(RUTA, b, { estado }, n);
  if (errorEmitidos?.code === "PGRST103") redirect(href(1));
  if (errorEmitidos) {
    console.error("[ncf/emitidos]", errorEmitidos.message);
    throw new Error("No se pudieron cargar los comprobantes.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [estado]);

  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
  const en30 = new Date(Date.now() + 30 * 86_400_000).toLocaleDateString("en-CA", {
    timeZone: "America/Santo_Domingo",
  });

  const alertas: string[] = [];
  for (const s of (secuencias ?? []) as any[]) {
    if (!s.activa || s.vence < hoy || s.siguiente > s.hasta) continue;
    const quedan = s.hasta - s.siguiente + 1;
    const totalSecuencia = s.hasta - s.desde + 1;
    if (quedan <= Math.max(10, totalSecuencia * 0.1)) {
      alertas.push(`La secuencia ${s.tipo} (${s.desde}-${s.hasta}) tiene solo ${quedan} números disponibles.`);
    }
    if (s.vence <= en30) alertas.push(`La secuencia ${s.tipo} (${s.desde}-${s.hasta}) vence el ${fechaCorta(s.vence)}.`);
  }

  const columnas: Columna<any>[] = [
    {
      titulo: "NCF",
      celda: (f) => (
        <>
          <span className="block font-mono font-medium">{f.ncf}</span>
          {f.estado === "anulada" && (
            <span className="text-xs text-danger">NCF anulado: repórtalo a la DGII (607/608)</span>
          )}
        </>
      ),
    },
    {
      titulo: "Factura / Cliente",
      celda: (f) => (
        <>
          <span className="block font-medium">{f.numero}</span>
          <span className="text-xs text-muted-foreground">{f.solicitudes?.clientes?.nombre}</span>
        </>
      ),
    },
    { titulo: "Fecha", desde: "sm", clase: "whitespace-nowrap", celda: (f) => fechaCorta(f.fecha) },
    { titulo: "Estado", celda: (f) => <EstadoFacturaBadge estado={f.estado} /> },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (f) => (
        <Acciones>
          <AccionIcono href={`/facturas/${f.id}`} titulo={`Ver factura ${f.numero}`} icono={Eye} />
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo="Control de NCF"
        subtitulo="Secuencias de comprobantes fiscales autorizadas por la DGII. Se asignan al emitir una factura cuando el cliente exige NCF."
        migas={[{ texto: "Administración" }, { texto: "Control de NCF" }]}
      />

      <AvisoError mensaje={error} />

      {alertas.length > 0 && (
        <ul className="flex flex-col gap-1 rounded border border-warning bg-warning/10 p-3 text-sm">
          {alertas.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}

      <Card titulo="Registrar secuencia autorizada">
        <form action={crearSecuencia} className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_auto] lg:items-end">
          <label className="flex flex-col gap-1">
            Tipo de comprobante
            <select name="tipo" className={campo} defaultValue="B01">
              {Object.keys(TIPOS_NCF).map((t) => (
                <option key={t} value={t}>{etiquetaNcf(t)}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Desde (N.º)
            <input name="desde" type="number" min="1" max="99999999" required placeholder="1" className={campo} />
          </label>
          <label className="flex flex-col gap-1">
            Hasta (N.º)
            <input name="hasta" type="number" min="1" max="99999999" required placeholder="100" className={campo} />
          </label>
          <label className="flex flex-col gap-1">
            Vence
            <input name="vence" type="date" required className={campo} />
          </label>
          <button className="cursor-pointer rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">Registrar</button>
        </form>
      </Card>

      <Card titulo="Secuencias">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-brand text-brand-foreground">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Tipo</th>
                <th className="px-3 font-semibold">Rango</th>
                <th className="px-3 font-semibold">Próximo NCF</th>
                <th className="px-3 font-semibold">Disponibles</th>
                <th className="px-3 font-semibold">Vence</th>
                <th className="px-3 font-semibold">Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {secuencias?.map((s: any) => {
                const e = estadoSecuencia(s, hoy);
                const quedan = Math.max(0, s.hasta - s.siguiente + 1);
                return (
                  <tr key={s.id} className="border-b last:border-0 odd:bg-card even:bg-muted/60">
                    <td className="px-3 py-2">{etiquetaNcf(s.tipo)}</td>
                    <td className="whitespace-nowrap px-3">{s.desde} – {s.hasta}</td>
                    <td className="whitespace-nowrap px-3 font-mono">
                      {s.siguiente <= s.hasta ? `${s.tipo}${String(s.siguiente).padStart(8, "0")}` : "—"}
                    </td>
                    <td className="px-3">{quedan}</td>
                    <td className="whitespace-nowrap px-3">{fechaCorta(s.vence)}</td>
                    <td className="px-3">
                      <span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${e.color}`}>{e.texto}</span>
                    </td>
                    <td>
                      <form action={cambiarEstadoSecuencia}>
                        <input type="hidden" name="secuencia_id" value={s.id} />
                        <input type="hidden" name="activa" value={s.activa ? "0" : "1"} />
                        <button className="cursor-pointer text-primary hover:underline">{s.activa ? "Desactivar" : "Activar"}</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
              {!secuencias?.length && (
                <tr>
                  <td colSpan={7} className="py-3 text-muted-foreground">
                    Aún no hay secuencias. Registra la que te autorizó la DGII.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <h2 className="-mb-2 text-base font-semibold">Comprobantes emitidos</h2>

      <FiltrosLista
        q={{ valor: b.q, placeholder: "NCF o N.º de factura" }}
        selects={[
          {
            nombre: "estado",
            etiqueta: "Estado",
            valor: estado,
            opciones: Object.entries(ESTADOS_FACTURA).map(([valor, e]) => ({ valor, texto: e.texto })),
          },
        ]}
        fechas={{ desde: b.desde, hasta: b.hasta }}
        por={b.por}
        hayFiltros={conFiltros}
        limpiarHref={RUTA}
      />

      <div className="flex flex-col gap-3">
        <TablaDatos
          columnas={columnas}
          filas={emitidos ?? []}
          clave={(f: any) => f.id}
          vacio={mensajeVacio("comprobantes", b, conFiltros)}
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function NcfPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
