import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Power, PowerOff, Save } from "lucide-react";
import { requireRol } from "@/lib/auth";
import {
  hayFiltros as hayFiltrosDe,
  hrefLista,
  leerBase,
  mensajeVacio,
  rangoFilas,
  uno,
  type Params,
} from "@/lib/listas";
import { Acciones } from "@/components/layout/accion-icono";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { TablaDatos, type Columna } from "@/components/layout/tabla";
import { actualizarPlaga, cambiarEstadoPlaga, crearPlaga } from "./acciones";

const RUTA = "/admin/plagas";
const campo = "border rounded px-3 py-2 bg-card w-full";
const entrada = "w-full min-w-32 rounded border bg-card px-2 py-1.5";
const boton = "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded text-primary hover:bg-primary/10";

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const error = uno(sp.error);
  const b = leerBase(sp);
  const estado = ["1", "0"].includes(uno(sp.activa)) ? uno(sp.activa) : "";
  const { supabase } = await requireRol("admin");
  const filas = rangoFilas(b);

  let consulta = supabase
    .from("plagas")
    .select("id, nombre, descripcion, activa", { count: "exact" })
    .order("activa", { ascending: false })
    .order("nombre")
    .range(filas.desde, filas.hasta);
  if (estado) consulta = consulta.eq("activa", estado === "1");
  if (b.q) consulta = consulta.or(`nombre.ilike.%${b.q}%,descripcion.ilike.%${b.q}%`);

  const { data: plagas, count, error: errorLista } = await consulta;

  const href = (n: number) => hrefLista(RUTA, b, { activa: estado }, n);
  if (errorLista?.code === "PGRST103") redirect(href(1));
  if (errorLista) {
    console.error("[plagas/lista]", errorLista.message);
    throw new Error("No se pudieron cargar las plagas.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [estado]);
  const idForm = (id: number) => `plaga-${id}`;

  const columnas: Columna<any>[] = [
    {
      titulo: "Nombre",
      celda: (p) => (
        <input form={idForm(p.id)} name="nombre" required maxLength={60} defaultValue={p.nombre} className={entrada} aria-label="Nombre" />
      ),
    },
    {
      titulo: "Descripción",
      desde: "sm",
      celda: (p) => (
        <input form={idForm(p.id)} name="descripcion" defaultValue={p.descripcion ?? ""} placeholder="Descripción" className={entrada} aria-label="Descripción" />
      ),
    },
    {
      titulo: "Estado",
      celda: (p) => (
        <span
          className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${
            p.activa ? "bg-success text-success-foreground" : "bg-muted text-foreground"
          }`}
        >
          {p.activa ? "Activa" : "Inactiva"}
        </span>
      ),
    },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (p) => (
        <Acciones>
          <form id={idForm(p.id)} action={actualizarPlaga}>
            <input type="hidden" name="plaga_id" value={p.id} />
            <button title={`Guardar ${p.nombre}`} aria-label={`Guardar ${p.nombre}`} className={boton}>
              <Save className="h-4 w-4" />
            </button>
          </form>
          <form action={cambiarEstadoPlaga}>
            <input type="hidden" name="plaga_id" value={p.id} />
            <input type="hidden" name="activa" value={p.activa ? "0" : "1"} />
            <button
              title={p.activa ? `Desactivar ${p.nombre}` : `Activar ${p.nombre}`}
              aria-label={p.activa ? `Desactivar ${p.nombre}` : `Activar ${p.nombre}`}
              className={boton}
            >
              {p.activa ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
            </button>
          </form>
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo="Catálogo de plagas"
        subtitulo="Las plagas activas se ofrecen al crear una solicitud y al registrar productos aplicados."
        migas={[{ texto: "Administración" }, { texto: "Catálogo de plagas" }]}
      />

      <AvisoError mensaje={error} />

      <Card titulo="Nueva plaga">
        <form action={crearPlaga} className="grid gap-2 text-sm sm:grid-cols-[1fr_2fr_auto]">
          <input name="nombre" required maxLength={60} placeholder="Nombre (ej: Cucarachas)" className={campo} aria-label="Nombre" />
          <input name="descripcion" placeholder="Descripción (opcional)" className={campo} aria-label="Descripción" />
          <button className="cursor-pointer rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">Agregar</button>
        </form>
      </Card>

      <p className="text-xs text-muted-foreground">
        Renombrar una plaga no cambia las solicitudes ni aplicaciones ya registradas, que guardan el nombre como texto.
        Para retirar una plaga de las listas, desactívala.
      </p>

      <FiltrosLista
        q={{ valor: b.q, placeholder: "Nombre o descripción" }}
        selects={[
          {
            nombre: "activa",
            etiqueta: "Estado",
            valor: estado,
            opciones: [
              { valor: "1", texto: "Activas" },
              { valor: "0", texto: "Inactivas" },
            ],
          },
        ]}
        por={b.por}
        hayFiltros={conFiltros}
        limpiarHref={RUTA}
      />

      <div className="flex flex-col gap-3">
        <TablaDatos
          columnas={columnas}
          filas={plagas ?? []}
          clave={(p: any) => p.id}
          vacio={
            conFiltros || total
              ? mensajeVacio("plagas", b, conFiltros)
              : "No hay plagas. Si acabas de crear el módulo, ejecuta migracion_plagas.sql en Supabase."
          }
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function PlagasPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
