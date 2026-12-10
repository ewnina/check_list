import { MESES } from "./agenda/constantes";
import { aISO, diasEnMes, partes, sumarDias } from "./agenda/fechas";

export type LineaFactura = { descripcion: string; cantidad: number; precio: number };

const dma = (iso: string) => iso.split("-").reverse().join("-");

/** Fin de un período de corte: el día de corte del mes (o el último día si el mes es más corto). */
function corteDe(anio: number, mes: number, diaCorte: number) {
  return aISO(anio, mes, Math.min(diaCorte, diasEnMes(anio, mes)));
}

/**
 * Período que se propone facturar:
 * - bajo demanda: del primer día del mes actual a hoy;
 * - mensual sin día de corte: el mes anterior completo;
 * - mensual con día de corte N: el último período ya cerrado (del día siguiente al corte anterior hasta el corte N).
 */
export function periodoPorDefecto(
  c: { ciclo_facturacion: string; dia_corte: number | null },
  hoy: string,
): { desde: string; hasta: string } {
  const [a, m] = partes(hoy);
  if (c.ciclo_facturacion === "bajo_demanda") return { desde: aISO(a, m, 1), hasta: hoy };

  const mesAnt = (anio: number, mes: number) => (mes === 1 ? { a: anio - 1, m: 12 } : { a: anio, m: mes - 1 });

  if (!c.dia_corte) {
    const p = mesAnt(a, m);
    return { desde: aISO(p.a, p.m, 1), hasta: aISO(p.a, p.m, diasEnMes(p.a, p.m)) };
  }

  const corteActual = corteDe(a, m, c.dia_corte);
  const fin = hoy >= corteActual ? { a, m } : mesAnt(a, m);
  const previo = mesAnt(fin.a, fin.m);
  return {
    desde: sumarDias(corteDe(previo.a, previo.m, c.dia_corte), 1),
    hasta: corteDe(fin.a, fin.m, c.dia_corte),
  };
}

/** «diciembre 2026» si el rango es un mes completo; si no, «dd-mm-aaaa al dd-mm-aaaa». */
export function etiquetaPeriodo(desde: string, hasta: string) {
  const [a, m, d] = partes(desde);
  const [a2, m2, d2] = partes(hasta);
  if (a === a2 && m === m2 && d === 1 && d2 === diasEnMes(a, m)) return `${MESES[m - 1]} ${a}`;
  return `${dma(desde)} al ${dma(hasta)}`;
}

/** Líneas de la factura según la modalidad de cobro del contrato. */
export function lineasDeContrato(
  modalidad: string,
  tarifa: number,
  visitas: { fecha: string; sede: string | null }[],
  desde: string,
  hasta: string,
): LineaFactura[] {
  if (modalidad === "cuota_fija") {
    return [{ descripcion: `Servicio de control de plagas – ${etiquetaPeriodo(desde, hasta)}`, cantidad: 1, precio: tarifa }];
  }
  const precio = modalidad === "por_visita" ? tarifa : 0;
  return visitas.map((v) => ({
    descripcion: `Visita de control de plagas – ${dma(v.fecha)}${v.sede ? ` (${v.sede})` : ""}`,
    cantidad: 1,
    precio,
  }));
}

/** Subtotal, ITBIS y total con la misma regla de redondeo que la base de datos (columnas generadas). */
export function totalesDe(lineas: LineaFactura[], impuestoPct: number) {
  const subtotal = Math.round(lineas.reduce((s, l) => s + l.cantidad * l.precio, 0) * 100) / 100;
  const impuesto = Math.round(subtotal * impuestoPct) / 100;
  return { subtotal, impuesto, total: Math.round((subtotal + impuesto) * 100) / 100 };
}
