export type ParamsAgenda = {
  y?: number | null;
  m?: number | null;
  d?: string | null;
  tipo?: string;
  equipo?: string;
  cliente?: number | null;
};

/** Enlace a la vista mensual conservando mes, día y filtros (todo viaja por GET). */
export function hrefAgenda(p: ParamsAgenda, ruta = "/agenda") {
  const q = new URLSearchParams();
  if (p.y) q.set("y", String(p.y));
  if (p.m) q.set("m", String(p.m));
  if (p.d) q.set("d", p.d);
  if (p.tipo) q.set("tipo", p.tipo);
  if (p.equipo) q.set("equipo", p.equipo);
  if (p.cliente) q.set("cliente", String(p.cliente));
  const texto = q.toString();
  return `${ruta}${texto ? `?${texto}` : ""}`;
}
