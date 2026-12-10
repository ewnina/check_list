// Fechas como texto 'YYYY-MM-DD'. Nunca se usa new Date('YYYY-MM-DD') (se interpreta en UTC y corre el día).

export const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function partes(iso: string): [number, number, number] {
  const [a, m, d] = iso.split("-").map(Number);
  return [a, m, d];
}

export function aISO(anio: number, mes: number, dia: number) {
  return `${String(anio).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export function diasEnMes(anio: number, mes: number) {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

/** 0 = domingo … 6 = sábado. */
export function diaSemana(iso: string) {
  const [a, m, d] = partes(iso);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

export function sumarDias(iso: string, n: number) {
  const [a, m, d] = partes(iso);
  const f = new Date(Date.UTC(a, m - 1, d + n));
  return aISO(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate());
}

/** Días entre dos fechas (b - a). */
export function diferenciaDias(a: string, b: string) {
  const [a1, m1, d1] = partes(a);
  const [a2, m2, d2] = partes(b);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000);
}

/** Lunes de la semana de la fecha. */
export function inicioSemana(iso: string) {
  const dia = diaSemana(iso);
  return sumarDias(iso, -((dia + 6) % 7));
}

export function esFechaValida(iso: string) {
  if (!ISO.test(iso)) return false;
  const [a, m, d] = partes(iso);
  return m >= 1 && m <= 12 && d >= 1 && d <= diasEnMes(a, m);
}
