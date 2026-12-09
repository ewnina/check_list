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
import { METODOS } from "@/lib/productos";
import { Acciones } from "@/components/layout/accion-icono";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { TablaDatos, type Columna } from "@/components/layout/tabla";
import { actualizarProducto, cambiarEstadoProducto, crearProducto } from "./acciones";

const RUTA = "/admin/productos";
const campo = "border rounded px-3 py-2 bg-card w-full";
const entrada = "w-full min-w-28 rounded border bg-card px-2 py-1.5";
const boton = "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded text-primary hover:bg-primary/10";
const rejilla = "grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-[1.3fr_1.3fr_1fr_1.2fr_1fr_1fr_auto]";

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const error = uno(sp.error);
  const b = leerBase(sp);
  const estado = ["1", "0"].includes(uno(sp.activo)) ? uno(sp.activo) : "";
  const { supabase } = await requireRol("admin");
  const filas = rangoFilas(b);

  let consulta = supabase
    .from("productos")
    .select("id, nombre, ingrediente_activo, dosis_sugerida, antidoto, metodo, registro_sanitario, activo", { count: "exact" })
    .order("activo", { ascending: false })
    .order("nombre")
    .range(filas.desde, filas.hasta);
  if (estado) consulta = consulta.eq("activo", estado === "1");
  if (b.q) consulta = consulta.or(`nombre.ilike.%${b.q}%,ingrediente_activo.ilike.%${b.q}%`);

  const { data: productos, count, error: errorLista } = await consulta;

  const href = (n: number) => hrefLista(RUTA, b, { activo: estado }, n);
  if (errorLista?.code === "PGRST103") redirect(href(1));
  if (errorLista) {
    console.error("[productos/lista]", errorLista.message);
    throw new Error("No se pudieron cargar los productos.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [estado]);
  const idForm = (id: number) => `producto-${id}`;

  const columnas: Columna<any>[] = [
    {
      titulo: "Producto",
      celda: (p) => (
        <input form={idForm(p.id)} name="nombre" required maxLength={80} defaultValue={p.nombre} className={entrada} aria-label="Producto" />
      ),
    },
    {
      titulo: "Ingrediente activo",
      desde: "sm",
      celda: (p) => (
        <input form={idForm(p.id)} name="ingrediente_activo" maxLength={120} defaultValue={p.ingrediente_activo ?? ""} className={entrada} aria-label="Ingrediente activo" />
      ),
    },
    {
      titulo: "Dosis",
      desde: "lg",
      celda: (p) => (
        <input form={idForm(p.id)} name="dosis_sugerida" maxLength={60} defaultValue={p.dosis_sugerida ?? ""} className={entrada} aria-label="Dosis sugerida" />
      ),
    },
    {
      titulo: "Antídoto",
      desde: "lg",
      celda: (p) => (
        <input form={idForm(p.id)} name="antidoto" maxLength={120} defaultValue={p.antidoto ?? ""} className={entrada} aria-label="Antídoto" />
      ),
    },
    {
      titulo: "Método",
      desde: "md",
      celda: (p) => (
        <select form={idForm(p.id)} name="metodo" defaultValue={p.metodo ?? ""} className={entrada} aria-label="Método">
          <option value="">—</option>
          {METODOS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      ),
    },
    {
      titulo: "Registro sanitario",
      desde: "lg",
      celda: (p) => (
        <input form={idForm(p.id)} name="registro_sanitario" maxLength={60} defaultValue={p.registro_sanitario ?? ""} className={entrada} aria-label="Registro sanitario" />
      ),
    },
    {
      titulo: "Estado",
      celda: (p) => (
        <span
          className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${
            p.activo ? "bg-success text-success-foreground" : "bg-muted text-foreground"
          }`}
        >
          {p.activo ? "Activo" : "Inactivo"}
        </span>
      ),
    },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (p) => (
        <Acciones>
          <form id={idForm(p.id)} action={actualizarProducto}>
            <input type="hidden" name="producto_id" value={p.id} />
            <button title={`Guardar ${p.nombre}`} aria-label={`Guardar ${p.nombre}`} className={boton}>
              <Save className="h-4 w-4" />
            </button>
          </form>
          <form action={cambiarEstadoProducto}>
            <input type="hidden" name="producto_id" value={p.id} />
            <input type="hidden" name="activo" value={p.activo ? "0" : "1"} />
            <button
              title={p.activo ? `Desactivar ${p.nombre}` : `Activar ${p.nombre}`}
              aria-label={p.activo ? `Desactivar ${p.nombre}` : `Activar ${p.nombre}`}
              className={boton}
            >
              {p.activo ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
            </button>
          </form>
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo="Catálogo de productos"
        subtitulo="Productos que se aplican en las visitas. Al elegir uno del catálogo se completan el ingrediente activo, la dosis y el método."
        migas={[{ texto: "Administración" }, { texto: "Catálogo de productos" }]}
      />

      <AvisoError mensaje={error} />

      <Card titulo="Nuevo producto">
        <form action={crearProducto} className={rejilla}>
          <input name="nombre" required maxLength={80} placeholder="Producto *" className={campo} aria-label="Producto" />
          <input name="ingrediente_activo" maxLength={120} placeholder="Ingrediente activo" className={campo} aria-label="Ingrediente activo" />
          <input name="dosis_sugerida" maxLength={60} placeholder="Dosis sugerida" className={campo} aria-label="Dosis sugerida" />
          <input name="antidoto" maxLength={120} placeholder="Antídoto" className={campo} aria-label="Antídoto" />
          <select name="metodo" className={campo} aria-label="Método">
            <option value="">Método</option>
            {METODOS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <input name="registro_sanitario" maxLength={60} placeholder="Registro sanitario" className={campo} aria-label="Registro sanitario" />
          <button className="cursor-pointer rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">Agregar</button>
        </form>
      </Card>

      <p className="text-xs text-muted-foreground">
        Las aplicaciones ya registradas guardan el nombre y la dosis como texto: editar un producto no las modifica.
        Para retirarlo de las listas, desactívalo. Verifica la dosis y el registro sanitario con la etiqueta del fabricante.
      </p>

      <FiltrosLista
        q={{ valor: b.q, placeholder: "Producto o ingrediente activo" }}
        selects={[
          {
            nombre: "activo",
            etiqueta: "Estado",
            valor: estado,
            opciones: [
              { valor: "1", texto: "Activos" },
              { valor: "0", texto: "Inactivos" },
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
          filas={productos ?? []}
          clave={(p: any) => p.id}
          vacio={
            conFiltros || total
              ? mensajeVacio("productos", b, conFiltros)
              : "Aún no hay productos. Si acabas de crear el módulo, ejecuta migracion_productos.sql en Supabase."
          }
          minAncho="40rem"
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function ProductosPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
