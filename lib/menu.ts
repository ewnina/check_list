import type { Rol } from "@/lib/auth";

export type IconoMenu =
  | "dashboard"
  | "solicitudes"
  | "evaluaciones"
  | "facturas"
  | "servicios"
  | "reportes"
  | "clientes"
  | "usuarios"
  | "catalogo"
  | "ncf"
  | "plagas"
  | "productos";

export type ItemMenu = {
  titulo: string;
  href: string;
  icono: IconoMenu;
  roles: Rol[];
};

const empleados: Rol[] = ["admin", "supervisor", "tecnico"];

export const MENU: ItemMenu[] = [
  { titulo: "Dashboard", href: "/dashboard", icono: "dashboard", roles: ["admin", "supervisor", "tecnico", "cliente"] },
  { titulo: "Solicitudes", href: "/solicitudes", icono: "solicitudes", roles: empleados },
  { titulo: "Mis solicitudes", href: "/solicitudes", icono: "solicitudes", roles: ["cliente"] },
  { titulo: "Evaluaciones", href: "/evaluaciones", icono: "evaluaciones", roles: empleados },
  { titulo: "Facturas", href: "/facturas", icono: "facturas", roles: ["admin"] },
  { titulo: "Mis facturas", href: "/facturas", icono: "facturas", roles: ["cliente"] },
  { titulo: "Servicios", href: "/servicios", icono: "servicios", roles: empleados },
  { titulo: "Reportes", href: "/reportes", icono: "reportes", roles: empleados },
  { titulo: "Mis reportes", href: "/reportes", icono: "reportes", roles: ["cliente"] },
  { titulo: "Clientes y sedes", href: "/admin/clientes", icono: "clientes", roles: ["admin"] },
  { titulo: "Usuarios y roles", href: "/admin/usuarios", icono: "usuarios", roles: ["admin"] },
  { titulo: "Catálogo de plagas", href: "/admin/plagas", icono: "plagas", roles: ["admin"] },
  { titulo: "Catálogo de productos", href: "/admin/productos", icono: "productos", roles: ["admin"] },
  { titulo: "Control de NCF", href: "/admin/ncf", icono: "ncf", roles: ["admin"] },
  { titulo: "Catálogo de checklist", href: "/admin/checklist", icono: "catalogo", roles: ["admin"] },
];

export function menuParaRol(rol: Rol) {
  return MENU.filter((i) => i.roles.includes(rol)).map(({ roles: _roles, ...resto }) => resto);
}
