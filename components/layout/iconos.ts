import {
  Activity,
  Bug,
  Building2,
  ClipboardCheck,
  ClipboardList,
  FlaskConical,
  FileBarChart,
  LayoutDashboard,
  ListChecks,
  Receipt,
  ScrollText,
  SprayCan,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { IconoMenu } from "@/lib/menu";

export const ICONOS: Record<IconoMenu, LucideIcon> = {
  dashboard: LayoutDashboard,
  solicitudes: ClipboardList,
  evaluaciones: ClipboardCheck,
  facturas: Receipt,
  servicios: SprayCan,
  reportes: FileBarChart,
  clientes: Building2,
  usuarios: Users,
  catalogo: ListChecks,
  ncf: ScrollText,
  plagas: Bug,
  productos: FlaskConical,
  operaciones: Activity,
};
