import { ISO, esFechaValida } from "./agenda/fechas";

export const MODALIDADES: Record<string, string> = {
  cuota_fija: "Cuota fija mensual",
  por_visita: "Por visita",
  manual: "Manual (líneas a mano)",
};

export const CICLOS: Record<string, string> = {
  mensual: "Mensual",
  bajo_demanda: "Bajo demanda",
};

export type DatosContrato = {
  cliente_id: number;
  sede_id: number | null;
  nombre: string;
  vigente_desde: string;
  vigente_hasta: string | null;
  modalidad_cobro: string;
  tarifa: number;
  impuesto_pct: number;
  ciclo_facturacion: string;
  dia_corte: number | null;
  activo: boolean;
  notas: string | null;
};

type Fuente = { get(nombre: string): unknown };
const texto = (f: Fuente, n: string) => String(f.get(n) ?? "").trim();

/** Campos del formulario de contrato (también sirven para devolver lo escrito tras un error). */
export const CAMPOS_CONTRATO = [
  "cliente_id", "sede_id", "nombre", "vigente_desde", "vigente_hasta", "indefinido", "modalidad_cobro",
  "tarifa", "impuesto_pct", "ciclo_facturacion", "dia_corte", "activo", "notas",
];

/** Valida el formulario. La pertenencia de la sede al cliente se comprueba en el servidor con la base de datos. */
export function leerContrato(f: Fuente): { datos: DatosContrato } | { error: string } {
  const cliente = Number(texto(f, "cliente_id"));
  if (!Number.isInteger(cliente) || cliente <= 0) return { error: "Elige el cliente." };

  const sedeTexto = texto(f, "sede_id");
  const sede = sedeTexto ? Number(sedeTexto) : null;
  if (sede !== null && (!Number.isInteger(sede) || sede <= 0)) return { error: "La sede no es válida." };

  const nombre = texto(f, "nombre").slice(0, 120);
  if (!nombre) return { error: "Escribe el nombre del contrato." };

  const desde = texto(f, "vigente_desde");
  if (!esFechaValida(desde)) return { error: "Elige la fecha de inicio de la vigencia." };
  // Un contrato es indefinido (sin fecha final) o tiene fecha final; no se deja la duración sin decidir.
  const indefinido = String(f.get("indefinido") ?? "") !== "";
  const hasta = indefinido ? "" : texto(f, "vigente_hasta");
  if (!indefinido && !hasta) return { error: "Elige la fecha final o marca «Duración indefinida»." };
  if (hasta && (!ISO.test(hasta) || !esFechaValida(hasta) || hasta < desde)) {
    return { error: "La fecha final debe ser válida y no anterior al inicio." };
  }

  const modalidad = texto(f, "modalidad_cobro");
  if (!(modalidad in MODALIDADES)) return { error: "Elige la modalidad de cobro." };
  const ciclo = texto(f, "ciclo_facturacion");
  if (!(ciclo in CICLOS)) return { error: "Elige el ciclo de facturación." };

  const tarifa = Number(texto(f, "tarifa").replace(",", ".") || 0);
  if (!Number.isFinite(tarifa) || tarifa < 0) return { error: "La tarifa debe ser un número mayor o igual a cero." };
  const impuesto = Number(texto(f, "impuesto_pct").replace(",", ".") || 18);
  if (!Number.isFinite(impuesto) || impuesto < 0 || impuesto > 100) return { error: "El ITBIS debe estar entre 0 y 100." };

  const corteTexto = texto(f, "dia_corte");
  const corte = corteTexto ? Number(corteTexto) : null;
  if (corte !== null && (!Number.isInteger(corte) || corte < 1 || corte > 31)) {
    return { error: "El día de corte debe estar entre 1 y 31." };
  }

  return {
    datos: {
      cliente_id: cliente,
      sede_id: sede,
      nombre,
      vigente_desde: desde,
      vigente_hasta: hasta || null,
      modalidad_cobro: modalidad,
      tarifa: Math.round(tarifa * 100) / 100,
      impuesto_pct: impuesto,
      ciclo_facturacion: ciclo,
      dia_corte: corte,
      activo: f.get("activo") !== null && f.get("activo") !== undefined,
      notas: texto(f, "notas").slice(0, 2000) || null,
    },
  };
}

export type EstadoContrato = "vigente" | "vencido" | "inactivo" | "futuro";

/** Estado de un contrato a una fecha 'YYYY-MM-DD'. */
export function estadoContrato(
  c: { vigente_desde: string; vigente_hasta: string | null; activo: boolean },
  hoy: string,
): EstadoContrato {
  if (!c.activo) return "inactivo";
  if (c.vigente_desde > hoy) return "futuro";
  if (c.vigente_hasta && c.vigente_hasta < hoy) return "vencido";
  return "vigente";
}

export const ESTADOS_CONTRATO: Record<EstadoContrato, { texto: string; color: string }> = {
  vigente: { texto: "Vigente", color: "bg-success text-success-foreground" },
  futuro: { texto: "Por iniciar", color: "bg-info text-info-foreground" },
  vencido: { texto: "Vencido", color: "bg-danger text-danger-foreground" },
  inactivo: { texto: "Inactivo", color: "bg-muted text-foreground" },
};

/** 'YYYY-MM-DD' → 'mm-aaaa'. */
export const mesAnio = (iso: string) => `${iso.slice(5, 7)}-${iso.slice(0, 4)}`;

/** 'YYYY-MM' (campo type=month) → primer día del mes, o null si no es válido. */
export function primerDiaDeMes(valor: string): string | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(valor)) return null;
  return `${valor}-01`;
}
