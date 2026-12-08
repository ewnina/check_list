import {
  Building2,
  ClipboardCheck,
  ClipboardList,
  FileBarChart,
  LayoutDashboard,
  ListChecks,
  Receipt,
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
};
