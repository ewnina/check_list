import { CICLOS, MODALIDADES } from "@/lib/contratos";

const campo = "w-full rounded border bg-card px-3 py-2";

export type ValoresContrato = {
  cliente_id: string;
  sede_id: string;
  nombre: string;
  vigente_desde: string;
  vigente_hasta: string;
  indefinido: boolean;
  modalidad_cobro: string;
  tarifa: string;
  impuesto_pct: string;
  ciclo_facturacion: string;
  dia_corte: string;
  activo: boolean;
  notas: string;
};

export const CONTRATO_NUEVO: ValoresContrato = {
  cliente_id: "",
  sede_id: "",
  nombre: "",
  vigente_desde: "",
  vigente_hasta: "",
  indefinido: true,
  modalidad_cobro: "cuota_fija",
  tarifa: "0",
  impuesto_pct: "18",
  ciclo_facturacion: "mensual",
  dia_corte: "",
  activo: true,
  notas: "",
};

/** Valores desde los parámetros de la URL cuando se vuelve de un error. */
export function valoresDeParams(sp: Record<string, string | string[] | undefined>): ValoresContrato {
  const g = (n: string, por: string) => {
    const v = sp[n];
    return (Array.isArray(v) ? v[0] : v) ?? por;
  };
  return {
    cliente_id: g("cliente_id", ""),
    sede_id: g("sede_id", ""),
    nombre: g("nombre", ""),
    vigente_desde: g("vigente_desde", ""),
    vigente_hasta: g("vigente_hasta", ""),
    indefinido: g("indefinido", "") !== "",
    modalidad_cobro: g("modalidad_cobro", "cuota_fija"),
    tarifa: g("tarifa", "0"),
    impuesto_pct: g("impuesto_pct", "18"),
    ciclo_facturacion: g("ciclo_facturacion", "mensual"),
    dia_corte: g("dia_corte", ""),
    activo: g("activo", "") !== "",
    notas: g("notas", ""),
  };
}

type Props = {
  accion: (formData: FormData) => void | Promise<void>;
  etiquetaBoton: string;
  valores: ValoresContrato;
  clientes: { id: number; nombre: string }[];
  sedes: { id: number; nombre: string; cliente_id: number }[];
  /** Al editar, el cliente no se puede cambiar. */
  clienteFijo?: boolean;
  contratoId?: number;
  /** Los supervisores ven el contrato sin tarifa ni edición. */
  soloLectura?: boolean;
};

export function FormularioContrato({ accion, etiquetaBoton, valores: v, clientes, sedes, clienteFijo, contratoId, soloLectura }: Props) {
  const nombreCliente = (id: number) => clientes.find((c) => c.id === id)?.nombre ?? "";
  return (
    <form action={accion} className="flex flex-col gap-4 text-sm">
      {contratoId && <input type="hidden" name="contrato_id" value={contratoId} />}
      <fieldset disabled={soloLectura} className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          Cliente
          {clienteFijo ? (
            <>
              <input type="hidden" name="cliente_id" value={v.cliente_id} />
              <input value={nombreCliente(Number(v.cliente_id))} readOnly className={`${campo} bg-muted`} />
            </>
          ) : (
            <select name="cliente_id" required defaultValue={v.cliente_id} className={campo}>
              <option value="">— Elige un cliente —</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
            </select>
          )}
        </label>

        <label className="flex flex-col gap-1">
          Sede
          <select name="sede_id" defaultValue={v.sede_id} className={campo}>
            <option value="">Todas las sedes del cliente</option>
            {sedes
              .filter((s) => !clienteFijo || String(s.cliente_id) === v.cliente_id)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {clienteFijo ? s.nombre : `${nombreCliente(s.cliente_id)} — ${s.nombre}`}
                </option>
              ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 sm:col-span-2">
          Nombre del contrato
          <input name="nombre" required maxLength={120} defaultValue={v.nombre} className={campo} />
        </label>

        <label className="flex flex-col gap-1">
          Vigente desde
          <input type="date" name="vigente_desde" required defaultValue={v.vigente_desde} className={campo} />
        </label>
        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            Vigente hasta
            <input type="date" name="vigente_hasta" defaultValue={v.vigente_hasta} className={campo} />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="indefinido" defaultChecked={v.indefinido} />
            Duración indefinida (sin fecha final)
          </label>
          <span className="text-xs text-muted-foreground">
            Si la marcas, el contrato corre desde la fecha de inicio hasta que lo desactives o le pongas una fecha final.
          </span>
        </div>

        <label className="flex flex-col gap-1">
          Modalidad de cobro
          <select name="modalidad_cobro" defaultValue={v.modalidad_cobro} className={campo}>
            {Object.entries(MODALIDADES).map(([valor, texto]) => (
              <option key={valor} value={valor}>{texto}</option>
            ))}
          </select>
        </label>

        {!soloLectura && (
          <label className="flex flex-col gap-1">
            Tarifa (RD$; mensual o por visita según la modalidad)
            <input type="number" name="tarifa" min="0" step="0.01" defaultValue={v.tarifa} className={campo} />
          </label>
        )}

        <label className="flex flex-col gap-1">
          ITBIS (%)
          <input type="number" name="impuesto_pct" min="0" max="100" step="0.01" defaultValue={v.impuesto_pct} className={campo} />
        </label>

        <label className="flex flex-col gap-1">
          Ciclo de facturación
          <select name="ciclo_facturacion" defaultValue={v.ciclo_facturacion} className={campo}>
            {Object.entries(CICLOS).map(([valor, texto]) => (
              <option key={valor} value={valor}>{texto}</option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          Día de corte (vacío = fin de mes)
          <input type="number" name="dia_corte" min="1" max="31" defaultValue={v.dia_corte} className={campo} />
        </label>

        <label className="flex items-center gap-2 sm:col-span-2">
          <input type="checkbox" name="activo" defaultChecked={v.activo} />
          Contrato activo
        </label>

        <label className="flex flex-col gap-1 sm:col-span-2">
          Notas
          <textarea name="notas" rows={3} maxLength={2000} defaultValue={v.notas} className={campo} />
        </label>
      </fieldset>

      {!soloLectura && (
        <div>
          <button className="cursor-pointer rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">
            {etiquetaBoton}
          </button>
        </div>
      )}
    </form>
  );
}
