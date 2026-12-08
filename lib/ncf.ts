export const TIPOS_NCF: Record<string, string> = {
  B01: "Crédito fiscal",
  B02: "Consumidor final",
  B03: "Nota de débito",
  B04: "Nota de crédito",
  B11: "Comprobante de compras",
  B12: "Registro único de ingresos",
  B13: "Gastos menores",
  B14: "Regímenes especiales",
  B15: "Gubernamental",
  B16: "Exportaciones",
  B17: "Pagos al exterior",
};

/** Tipos que se pueden elegir en una factura de servicios. */
export const TIPOS_FACTURA = ["B01", "B02", "B14", "B15", "B16"] as const;

/** Tipos que exigen que el cliente tenga RNC. */
export const TIPOS_CON_RNC = ["B01", "B14", "B15"];

export function etiquetaNcf(tipo: string) {
  return `${tipo} · ${TIPOS_NCF[tipo] ?? tipo}`;
}
