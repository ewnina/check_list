import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Perfil = {
  id: string;
  nombre: string;
  rol: "admin" | "supervisor" | "tecnico" | "cliente";
  cliente_id: number | null;
};

/** Devuelve el cliente de Supabase y el perfil del usuario logueado (o redirige al login). */
export async function getSesion() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("id, nombre, rol, cliente_id")
    .eq("id", user.id)
    .single<Perfil>();

  const esEmpleado = !!perfil && perfil.rol !== "cliente";
  return { supabase, user, perfil, esEmpleado };
}

export const ESTADOS: Record<string, { texto: string; color: string }> = {
  pendiente: { texto: "Pendiente", color: "bg-yellow-100 text-yellow-800" },
  en_evaluacion: { texto: "En evaluación", color: "bg-blue-100 text-blue-800" },
  evaluada: { texto: "Evaluada", color: "bg-indigo-100 text-indigo-800" },
  facturada: { texto: "Facturada", color: "bg-purple-100 text-purple-800" },
  en_servicio: { texto: "En servicio", color: "bg-orange-100 text-orange-800" },
  completada: { texto: "Completada", color: "bg-green-100 text-green-800" },
  cancelada: { texto: "Cancelada", color: "bg-gray-200 text-gray-700" },
};

export function EstadoBadge({ estado }: { estado: string }) {
  const e = ESTADOS[estado] ?? { texto: estado, color: "bg-gray-100" };
  return (
    <span className={`text-xs font-medium px-2 py-1 rounded ${e.color}`}>
      {e.texto}
    </span>
  );
}

export const ESTADOS_FACTURA: Record<string, { texto: string; color: string }> = {
  borrador: { texto: "Borrador", color: "bg-gray-200 text-gray-700" },
  emitida: { texto: "Emitida", color: "bg-blue-100 text-blue-800" },
  pagada: { texto: "Pagada", color: "bg-green-100 text-green-800" },
  anulada: { texto: "Anulada", color: "bg-red-100 text-red-800" },
};

export function EstadoFacturaBadge({ estado }: { estado: string }) {
  const e = ESTADOS_FACTURA[estado] ?? { texto: estado, color: "bg-gray-100" };
  return (
    <span className={`text-xs font-medium px-2 py-1 rounded ${e.color}`}>
      {e.texto}
    </span>
  );
}

export function moneda(valor: number | string | null | undefined) {
  const n = Number(valor ?? 0);
  return `RD$ ${n.toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function fechaCorta(valor: string | null | undefined) {
  if (!valor) return "—";
  const [a, m, d] = valor.slice(0, 10).split("-");
  return `${d}-${m}-${a}`;
}
