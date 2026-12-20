import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Download, Eye, FileSearch, Plus } from "lucide-react";
import { requireRol } from "@/lib/auth";
import { ESTADOS_FACTURA, EstadoFacturaBadge, fechaCorta, moneda } from "@/lib/fumi";
import {
  enteroPositivo,
  hayFiltros as hayFiltrosDe,
  hrefLista,
  leerBase,
  mensajeVacio,
  rangoFilas,
  uno,
  type Params,
} from "@/lib/listas";
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { TablaDatos, type Columna } from "@/components/layout/tabla";

const RUTA = "/facturas";

async function Lista({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const b = leerBase(sp, true);
  const estado = uno(sp.estado) in ESTADOS_FACTURA ? uno(sp.estado) : "";
  const { supabase, perfil } = await requireRol("admin", "cliente");
  const esAdmin = perfil.rol === "admin";
  const cliente = esAdmin ? enteroPositivo(uno(sp.cliente)) : null;
  const filas = rangoFilas(b);

  let consulta = supabase
    .from("facturas")
    .select("id, numero, ncf, fecha, total, estado, cliente_id, clientes(nombre), contratos(nombre), sedes(nombre)", {
      count: "exact",
    })
    .order("id", { ascending: false })
    .range(filas.desde, filas.hasta);

  if (estado) consulta = consulta.eq("estado", estado);
  if (cliente) consulta = consulta.eq("cliente_id", cliente);
  if (b.desde) consulta = consulta.gte("fecha", b.desde);
  if (b.hasta) consulta = consulta.lte("fecha", b.hasta);
  if (b.q) consulta = consulta.or(`numero.ilike.%${b.q}%,ncf.ilike.%${b.q}%`);

  const [{ data: facturas, count, error }, { data: clientes }] = await Promise.all([
    consulta,
    esAdmin ? supabase.from("clientes").select("id, nombre").order("nombre") : Promise.resolve({ data: [] }),
  ]);

  const href = (n: number) => hrefLista(RUTA, b, { estado, cliente }, n);
  if (error?.code === "PGRST103") redirect(href(1));
  if (error) {
    console.error("[facturas/lista]", error.message);
    throw new Error("No se pudieron cargar las facturas.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [estado, cliente]);

  const columnas: Columna<any>[] = [
    { titulo: "Factura", clase: "whitespace-nowrap font-medium", celda: (f) => f.numero ?? `#${f.id}` },
    {
      titulo: esAdmin ? "Cliente / Sede" : "Sede",
      celda: (f) => (
        <>
          {esAdmin && <span className="block font-medium">{f.clientes?.nombre}</span>}
          <span className={esAdmin ? "text-xs text-muted-foreground" : "font-medium"}>{f.sedes?.nombre ?? (f.contratos ? `Contrato ${f.contratos.nombre}` : "")}</span>
        </>
      ),
    },
    { titulo: "Fecha", desde: "sm", clase: "whitespace-nowrap", celda: (f) => fechaCorta(f.fecha) },
    { titulo: "NCF", desde: "lg", clase: "whitespace-nowrap font-mono text-xs", celda: (f) => f.ncf ?? "—" },
    { titulo: "Total", derecha: true, clase: "whitespace-nowrap", celda: (f) => moneda(f.total) },
    { titulo: "Estado", celda: (f) => <EstadoFacturaBadge estado={f.estado} /> },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (f) => (
        <Acciones>
          <AccionIcono href={`${RUTA}/${f.id}`} titulo={`Ver factura ${f.numero ?? f.id}`} icono={Eye} />
          <AccionIcono href={`${RUTA}/${f.id}/pdf?ver=1`} titulo={`Vista previa de la factura ${f.numero ?? f.id}`} icono={FileSearch} nuevaPestana />
          <AccionIcono href={`${RUTA}/${f.id}/pdf`} titulo={`Descargar PDF de la factura ${f.numero ?? f.id}`} icono={Download} externa />
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo={esAdmin ? "Facturas" : "Mis facturas"}
        migas={[{ texto: "Facturas" }]}
        acciones={
          esAdmin ? (
            <Link href={`${RUTA}/nueva`} className="inline-flex items-center gap-1 rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:opacity-90">
              <Plus className="h-4 w-4" /> Nueva factura
            </Link>
          ) : undefined
        }
      />

      <FiltrosLista
        q={{ valor: b.q, placeholder: "N.º de factura o NCF" }}
        selects={[
          {
            nombre: "estado",
            etiqueta: "Estado",
            valor: estado,
            opciones: Object.entries(ESTADOS_FACTURA).map(([valor, e]) => ({ valor, texto: e.texto })),
          },
          ...(esAdmin
            ? [
                {
                  nombre: "cliente",
                  etiqueta: "Cliente",
                  valor: cliente ?? "",
                  opciones: (clientes ?? []).map((c: any) => ({ valor: c.id, texto: c.nombre })),
                },
              ]
            : []),
        ]}
        fechas={{ desde: b.desde, hasta: b.hasta }}
        por={b.por}
        hayFiltros={conFiltros}
        limpiarHref={RUTA}
      />

      <div className="flex flex-col gap-3">
        <TablaDatos
          columnas={columnas}
          filas={facturas ?? []}
          clave={(f: any) => f.id}
          vacio={mensajeVacio("facturas", b, conFiltros)}
          minAncho="38rem"
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function FacturasPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista searchParams={searchParams} />
    </Suspense>
  );
}
