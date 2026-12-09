export type Params = Record<string, string | string[] | undefined>;

export const TAMANOS = [10, 25, 50];
export const ZONA = "-04:00"; // República Dominicana
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function uno(valor: string | string[] | undefined) {
  return (Array.isArray(valor) ? valor[0] : valor) ?? "";
}

export function enteroPositivo(valor: string) {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Quita los caracteres que rompen la sintaxis de los filtros de PostgREST. */
export function limpiarBusqueda(texto: string) {
  return texto.replace(/[,()%*_\\"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

/** Primer y último día del mes actual (hora de República Dominicana). */
export function mesActual() {
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
  const [anio, mes] = hoy.split("-").map(Number);
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const mm = String(mes).padStart(2, "0");
  return { desde: `${anio}-${mm}-01`, hasta: `${anio}-${mm}-${String(ultimo).padStart(2, "0")}` };
}

/**
 * Parámetros comunes de una lista: búsqueda, tamaño de página, página y (opcional) fechas.
 * Sin parámetro de fecha = primera visita (mes actual); con parámetro vacío = el usuario quitó el filtro.
 */
export function leerBase(sp: Params, conFechas = false) {
  const mes = mesActual();
  const por = Number(uno(sp.por));
  const pagina = Number(uno(sp.pagina));
  const desde = conFechas ? (sp.desde === undefined ? mes.desde : uno(sp.desde)) : "";
  const hasta = conFechas ? (sp.hasta === undefined ? mes.hasta : uno(sp.hasta)) : "";
  return {
    mes,
    conFechas,
    q: limpiarBusqueda(uno(sp.q)),
    desde: FECHA.test(desde) ? desde : "",
    hasta: FECHA.test(hasta) ? hasta : "",
    por: TAMANOS.includes(por) ? por : TAMANOS[0],
    pagina: Number.isInteger(pagina) && pagina > 0 ? pagina : 1,
  };
}

export type Base = ReturnType<typeof leerBase>;

export function rangoFilas(b: Pick<Base, "pagina" | "por">) {
  const desde = (b.pagina - 1) * b.por;
  return { desde, hasta: desde + b.por - 1 };
}

/** Límites de un día completo en hora local, para comparar con columnas timestamptz. */
export const inicioDia = (fecha: string) => `${fecha}T00:00:00${ZONA}`;
export const finDia = (fecha: string) => `${fecha}T23:59:59.999${ZONA}`;

export function hrefLista(
  ruta: string,
  b: Base,
  extras: Record<string, string | number | null | undefined>,
  pagina: number,
) {
  const q = new URLSearchParams();
  if (b.q) q.set("q", b.q);
  for (const [clave, valor] of Object.entries(extras)) {
    if (valor !== null && valor !== undefined && valor !== "") q.set(clave, String(valor));
  }
  if (b.conFechas) {
    q.set("desde", b.desde);
    q.set("hasta", b.hasta);
  }
  if (b.por !== TAMANOS[0]) q.set("por", String(b.por));
  if (pagina > 1) q.set("pagina", String(pagina));
  const texto = q.toString();
  return `${ruta}${texto ? `?${texto}` : ""}`;
}

export function hayFiltros(b: Base, extras: unknown[] = []) {
  const fueraDelMes = b.conFechas && (b.desde !== b.mes.desde || b.hasta !== b.mes.hasta);
  return !!b.q || extras.some(Boolean) || fueraDelMes;
}

export function mensajeVacio(plural: string, b: Base, conFiltros: boolean) {
  if (conFiltros) return `No hay ${plural} con esos filtros.`;
  return b.conFechas
    ? `No hay ${plural} este mes. Borra las fechas y pulsa Filtrar para ver todas.`
    : `Todavía no hay ${plural}.`;
}
