import type { ValoresForm } from "@/lib/agenda/formulario";

const campo = "rounded border bg-card px-3 py-2";

// Orden lunes a domingo; el valor es el día de la semana (0 = domingo).
const DIAS: [number, string][] = [
  [1, "Lunes"], [2, "Martes"], [3, "Miércoles"], [4, "Jueves"], [5, "Viernes"], [6, "Sábado"], [0, "Domingo"],
];
const POSICIONES: [number, string][] = [[1, "1.º"], [2, "2.º"], [3, "3.º"], [4, "4.º"], [-1, "Último"]];

/** Sección «Repetición». Sin JavaScript, los campos de todos los tipos están visibles; solo cuentan los del tipo elegido. */
export function SelectorRegla({ valores }: { valores: ValoresForm }) {
  return (
    <fieldset className="flex flex-col gap-3 rounded border bg-card p-3 text-sm">
      <legend className="px-1 font-medium">Repetición</legend>

      <label className="flex max-w-sm flex-col gap-1">
        Se repite
        <select name="repetir" defaultValue={valores.repetir} className={campo}>
          <option value="">No se repite</option>
          <option value="semanal">Cada semana (varios días)</option>
          <option value="mensual_posicion">Mensual por posición (ej. primer lunes)</option>
          <option value="mensual_dia">Mensual por día del mes</option>
          <option value="ultimo_dia_mes">Último día de cada mes</option>
        </select>
      </label>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-muted-foreground">Días de la semana (semanal y mensual por posición)</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {DIAS.map(([valor, texto]) => (
            <label key={valor} className="flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" name="dias" value={valor} defaultChecked={valores.dias.includes(valor)} />
              {texto}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex max-w-xs flex-col gap-1">
        <span className="text-muted-foreground">Cada cuántas semanas (semanal)</span>
        <select name="cada" defaultValue={valores.cada} className={campo}>
          <option value={1}>Cada semana</option>
          <option value={2}>Cada 2 semanas (quincenal)</option>
          <option value={3}>Cada 3 semanas</option>
          <option value={4}>Cada 4 semanas</option>
        </select>
      </label>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-muted-foreground">Posición en el mes (mensual por posición)</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {POSICIONES.map(([valor, texto]) => (
            <label key={valor} className="flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" name="posiciones" value={valor} defaultChecked={valores.posiciones.includes(valor)} />
              {texto}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex max-w-xs flex-col gap-1">
        <span className="text-muted-foreground">Día del mes (mensual por día; si el mes es más corto, el último día)</span>
        <input type="number" name="dia_mes" min={1} max={31} defaultValue={valores.diaMes} className={campo} />
      </label>

      <label className="flex max-w-xs flex-col gap-1">
        <span>Hasta (opcional)</span>
        <input type="date" name="hasta" defaultValue={valores.hasta} className={campo} />
        <span className="text-xs text-muted-foreground">Sin fecha final se generan 12 meses; luego puedes extender.</span>
      </label>
    </fieldset>
  );
}
