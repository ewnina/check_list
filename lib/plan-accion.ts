import { fechaCorta } from "@/lib/fumi";

export const PLAN_ESTADOS: Record<string, string> = {
  pendiente: "Pendiente",
  en_proceso: "En proceso",
  cumplido: "Cumplido",
};

type Plan = { plan_estado?: string | null; plan_fecha?: string | null };

/** «Status Plan de acción - Fecha» del reporte: «En proceso · 12-01-2027», o «—» si no hay nada. */
export function textoPlan(h: Plan) {
  const partes = [h.plan_estado ? (PLAN_ESTADOS[h.plan_estado] ?? h.plan_estado) : null, h.plan_fecha ? fechaCorta(h.plan_fecha) : null];
  return partes.filter(Boolean).join(" · ") || "—";
}
