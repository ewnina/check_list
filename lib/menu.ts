import type { Rol } from "@/lib/auth";

export type IconoMenu =
  | "dashboard"
  | "solicitudes"
  | "evaluaciones"
  | "agenda"
  | "contratos"
  | "mensual"
  | "pendientes"
  | "cotizaciones"
  | "facturas"
  | "servicios"
  | "reportes"
  | "clientes"
  | "usuarios"
  | "catalogo"
  | "ncf"
  | "plagas"
  | "productos"
  | "operaciones"
  | "checklist";

export type Seccion = "principal" | "operacion" | "facturacion" | "administracion" | "catalogos";

export type ItemMenu = {
  titulo: string;
  href: string;
  icono: IconoMenu;
  seccion: Seccion;
  roles: Rol[];
};

/** Item ya filtrado por rol, listo para enviarse al cliente. */
export type ItemVisible = Omit<ItemMenu, "roles" | "seccion">;

export type GrupoMenu = { id: Seccion; titulo: string | null; items: ItemVisible[] };

const SECCIONES: { id: Seccion; titulo: string | null }[] = [
  { id: "principal", titulo: null },
  { id: "operacion", titulo: "Operación" },
  { id: "facturacion", titulo: "Facturación" },
  { id: "administracion", titulo: "Administración" },
  { id: "catalogos", titulo: "Catálogos" },
];

const empleados: Rol[] = ["admin", "supervisor", "tecnico"];

export const MENU: ItemMenu[] = [
  { titulo: "Dashboard", href: "/dashboard", icono: "dashboard", seccion: "principal", roles: ["admin", "supervisor", "tecnico", "cliente"] },

  { titulo: "Solicitudes", href: "/solicitudes", icono: "solicitudes", seccion: "operacion", roles: empleados },
  { titulo: "Mis solicitudes", href: "/solicitudes", icono: "solicitudes", seccion: "operacion", roles: ["cliente"] },
  { titulo: "Agenda", href: "/agenda", icono: "agenda", seccion: "operacion", roles: empleados },
  { titulo: "Mi calendario", href: "/agenda", icono: "agenda", seccion: "operacion", roles: ["cliente"] },
  { titulo: "Check list", href: "/checklist", icono: "checklist", seccion: "operacion", roles: empleados },
  { titulo: "Mis check list", href: "/checklist", icono: "checklist", seccion: "operacion", roles: ["cliente"] },
  { titulo: "Evaluaciones", href: "/evaluaciones", icono: "evaluaciones", seccion: "operacion", roles: empleados },
  { titulo: "Servicios", href: "/servicios", icono: "servicios", seccion: "operacion", roles: empleados },
  { titulo: "Pendientes", href: "/servicios/pendientes", icono: "pendientes", seccion: "operacion", roles: ["admin", "supervisor"] },
  { titulo: "Operaciones", href: "/operaciones", icono: "operaciones", seccion: "operacion", roles: empleados },
  { titulo: "Reportes", href: "/reportes", icono: "reportes", seccion: "operacion", roles: empleados },
  { titulo: "Cumplimiento por cliente", href: "/reportes/contratos", icono: "reportes", seccion: "operacion", roles: empleados },
  { titulo: "Mis reportes", href: "/reportes", icono: "reportes", seccion: "operacion", roles: ["cliente"] },

  { titulo: "Cotizaciones", href: "/cotizaciones", icono: "cotizaciones", seccion: "facturacion", roles: ["admin"] },
  { titulo: "Mis cotizaciones", href: "/cotizaciones", icono: "cotizaciones", seccion: "facturacion", roles: ["cliente"] },
  { titulo: "Facturas", href: "/facturas", icono: "facturas", seccion: "facturacion", roles: ["admin"] },
  { titulo: "Facturación frecuencia", href: "/facturas/mensual", icono: "mensual", seccion: "facturacion", roles: ["admin"] },
  { titulo: "Mis facturas", href: "/facturas", icono: "facturas", seccion: "facturacion", roles: ["cliente"] },
  { titulo: "Control de NCF", href: "/admin/ncf", icono: "ncf", seccion: "facturacion", roles: ["admin"] },

  { titulo: "Contratos", href: "/admin/contratos", icono: "contratos", seccion: "administracion", roles: ["admin", "supervisor"] },
  { titulo: "Nuevo contrato", href: "/admin/contratos/nuevo", icono: "contratos", seccion: "administracion", roles: ["admin"] },
  { titulo: "Clientes y sedes", href: "/admin/clientes", icono: "clientes", seccion: "administracion", roles: ["admin"] },
  { titulo: "Usuarios y roles", href: "/admin/usuarios", icono: "usuarios", seccion: "administracion", roles: ["admin"] },

  { titulo: "Catálogo de checklist", href: "/admin/checklist", icono: "catalogo", seccion: "catalogos", roles: ["admin"] },
  { titulo: "Catálogo de plagas", href: "/admin/plagas", icono: "plagas", seccion: "catalogos", roles: ["admin"] },
  { titulo: "Catálogo de productos", href: "/admin/productos", icono: "productos", seccion: "catalogos", roles: ["admin"] },
];

export function menuParaRol(rol: Rol): GrupoMenu[] {
  return SECCIONES.map(({ id, titulo }) => ({
    id,
    titulo,
    items: MENU.filter((i) => i.seccion === id && i.roles.includes(rol)).map(
      ({ roles: _roles, seccion: _seccion, ...resto }) => resto,
    ),
  })).filter((g) => g.items.length > 0);
}
