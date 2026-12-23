import Link from "next/link";
import { CalendarSearch } from "lucide-react";
import { EQUIPOS, ESTADOS_AGENDA, TIPOS, fechaLarga, horaTexto } from "@/lib/agenda/constantes";
import { diaSemana } from "@/lib/agenda/fechas";
import { PREDEFINIDOS, type ValoresForm } from "@/lib/agenda/formulario";
import { crearAgenda, editarAgenda } from "@/app/(app)/agenda/acciones";
import { Card } from "@/components/layout/card";
import type { OpcionSede } from "@/lib/checklist-datos";
import { SelectorPersonal } from "./selector-personal";
import { SelectorSedesCliente } from "./selector-sedes-cliente";
import { SelectorRegla } from "./selector-regla";

const campo = "w-full rounded border bg-card px-3 py-2";
const TIPOS_ACTIVIDAD = ["reunion", "capacitacion", "mantenimiento", "checklist", "solicitud", "otro"] as const;

export type VistaPrevia = { descripcion: string; fechas: string[]; total: number; avisos: string[] };

type Props = {
  modo: "crear" | "editar";
  valores: ValoresForm;
  servicios: { id: number; texto: string }[];
  /** Contratos vigentes: alternativa al servicio (la visita va al servicio del mes del contrato). */
  contratos: { id: number; texto: string }[];
  /** Sedes de los clientes con contrato (para contratos de todas las sedes). */
  sedesContrato: { id: number; texto: string }[];
  /** Todas las sedes con su cliente, para programar un check list. */
  sedesCatalogo: OpcionSede[];
  /** Solicitudes de servicio que se pueden agendar (tipo «Solicitud de servicio»). */
  solicitudes: { id: number; texto: string }[];
  perfiles: { id: string; nombre: string; rol: string }[];
  vista?: VistaPrevia | null;
  cancelarHref: string;
  /** Solo en modo editar. */
  edicion?: { origen: "visita" | "actividad"; id: number; repetida: boolean; servicioTexto?: string; personalServicio?: string[] };
};

/** Opciones de hora cada 30 minutos; si la hora actual no está en la lista, se agrega. */
function opcionesHora(actual: string) {
  const horas: string[] = [];
  for (let h = 0; h < 24; h++) for (const m of [0, 30]) horas.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
  if (actual && !horas.includes(actual)) horas.push(actual);
  return horas.sort();
}

function SelectHora({ nombre, etiqueta, valor }: { nombre: string; etiqueta: string; valor: string }) {
  return (
    <label className="flex min-w-36 flex-1 flex-col gap-1">
      {etiqueta}
      <select name={nombre} defaultValue={valor} className={campo}>
        <option value="">— Según el turno —</option>
        {opcionesHora(valor).map((h) => (
          <option key={h} value={h}>{horaTexto(h)}</option>
        ))}
      </select>
    </label>
  );
}

export function FormularioAgenda({ modo, valores: v, servicios, contratos, sedesContrato, sedesCatalogo, solicitudes, perfiles, vista, cancelarHref, edicion }: Props) {
  const editar = modo === "editar";
  const esVisita = v.tipo === "visita";
  const boton = "cursor-pointer rounded px-4 py-2 text-sm";

  return (
    <form className="flex flex-col gap-4">
      {edicion && (
        <>
          <input type="hidden" name="origen" value={edicion.origen} />
          <input type="hidden" name="id" value={edicion.id} />
        </>
      )}

      <Card titulo="Qué se agenda">
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          {editar && esVisita ? (
            <>
              <input type="hidden" name="tipo" value="visita" />
              <input type="hidden" name="servicio_id" value={v.servicioId ?? ""} />
              <p className="sm:col-span-2">
                <span className="text-muted-foreground">Visita de servicio: </span>
                {edicion?.servicioTexto}
              </p>
            </>
          ) : (
            <>
              <label className="flex flex-col gap-1">
                Tipo
                <select name="tipo" defaultValue={v.tipo} className={campo}>
                  {(editar ? TIPOS_ACTIVIDAD : (Object.keys(TIPOS) as (keyof typeof TIPOS)[])).map((t) => (
                    <option key={t} value={t}>{TIPOS[t].texto}</option>
                  ))}
                </select>
              </label>

              {!editar && (
                <label className="flex flex-col gap-1">
                  Servicio (solo para visitas)
                  <select name="servicio_id" defaultValue={v.servicioId ?? ""} className={campo}>
                    <option value="">— Elige un servicio —</option>
                    {servicios.map((s) => (
                      <option key={s.id} value={s.id}>{s.texto}</option>
                    ))}
                  </select>
                </label>
              )}

              {!editar && !!contratos.length && (
                <>
                  <label className="flex flex-col gap-1">
                    Contrato (en lugar del servicio)
                    <select name="contrato_id" defaultValue={v.contratoId ?? ""} className={campo}>
                      <option value="">— Ninguno —</option>
                      {contratos.map((c) => (
                        <option key={c.id} value={c.id}>{c.texto}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    Sede (solo si el contrato cubre todas las sedes)
                    <select name="sede_id" defaultValue={v.sedeId ?? ""} className={campo}>
                      <option value="">— Según el contrato —</option>
                      {sedesContrato.map((s) => (
                        <option key={s.id} value={s.id}>{s.texto}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              <label className="flex flex-col gap-1 sm:col-span-2">
                Solicitud (solo para «Solicitud de servicio»; usa su cliente, sede y descripción)
                <select name="solicitud_id" defaultValue={v.solicitudId ?? ""} className={campo}>
                  <option value="">— Elige una solicitud —</option>
                  {solicitudes.map((s) => (
                    <option key={s.id} value={s.id}>{s.texto}</option>
                  ))}
                </select>
              </label>

              <SelectorSedesCliente sedes={sedesCatalogo} clienteInicial={v.clienteId} sedesIniciales={v.sedeIds} />

              <label className="flex flex-col gap-1 sm:col-span-2">
                Título (para reuniones, capacitaciones, mantenimiento y otros; en un check list se arma solo)
                <input name="titulo" maxLength={120} defaultValue={v.titulo} className={campo} />
              </label>
            </>
          )}
        </div>
      </Card>

      <Card titulo="Cuándo">
        <div className="flex flex-col gap-3 text-sm">
          <div className="flex flex-wrap gap-3">
            <label className="flex min-w-40 flex-1 flex-col gap-1">
              Fecha{editar && edicion?.repetida ? " (solo para «Solo esta»)" : ""}
              <input type="date" name="fecha" defaultValue={v.fecha} className={campo} />
            </label>
            <label className="flex min-w-56 flex-[2] flex-col gap-1">
              Turno
              <select name="turno_pred" defaultValue={v.turnoPred} className={campo}>
                {Object.entries(PREDEFINIDOS).map(([clave, p]) => (
                  <option key={clave} value={clave}>{p.texto}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            <SelectHora nombre="hora_inicio" etiqueta="Hora de inicio" valor={v.horaInicio} />
            <SelectHora nombre="hora_fin" etiqueta="Hora de fin" valor={v.horaFin} />
          </div>
          <p className="text-xs text-muted-foreground">
            Si dejas las horas en «Según el turno», se completan con las del turno elegido. Sin hora de fin se asume 1 hora para detectar conflictos.
          </p>

          <div className="flex flex-wrap gap-3">
            <label className="flex min-w-40 flex-1 flex-col gap-1">
              Equipo
              <select name="equipo" defaultValue={v.equipo} className={campo}>
                {Object.entries(EQUIPOS).map(([valor, texto]) => (
                  <option key={valor} value={valor}>{texto}</option>
                ))}
              </select>
            </label>
            <label className="flex min-w-40 flex-1 flex-col gap-1">
              Estado
              <select name="estado" defaultValue={v.estado} className={campo}>
                {Object.entries(ESTADOS_AGENDA).map(([valor, e]) => (
                  <option key={valor} value={valor}>{e.texto}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </Card>

      {editar && esVisita ? (
        <Card titulo="Personal">
          <p className="text-sm text-muted-foreground">
            El personal de una visita es el del servicio; se gestiona en la pantalla de Servicios.
          </p>
        </Card>
      ) : (
        <Card titulo="Personal y notas">
          <div className="flex flex-col gap-3">
            {!editar && (
              <p className="text-xs text-muted-foreground">
                El personal y las notas aplican a las actividades internas; una visita de servicio usa el personal del servicio.
              </p>
            )}
            <SelectorPersonal perfiles={perfiles} seleccionados={v.personal} />
            <label className="flex flex-col gap-1 text-sm">
              Notas
              <textarea name="notas" rows={3} maxLength={2000} defaultValue={v.notas} className={campo} />
            </label>
          </div>
        </Card>
      )}

      <SelectorRegla valores={v} />

      {vista && (
        <Card titulo="Vista previa de la repetición">
          <div className="flex flex-col gap-2 text-sm">
            <p className="font-medium">{vista.descripcion}</p>
            <p className="text-muted-foreground">
              {vista.total} fecha{vista.total === 1 ? "" : "s"} en total. Las próximas {vista.fechas.length}:
            </p>
            <ol className="list-inside list-decimal">
              {vista.fechas.map((f) => (
                <li key={f}>
                  {fechaLarga(f, diaSemana(f))}
                </li>
              ))}
            </ol>
            {vista.avisos.map((a) => (
              <p key={a} className="rounded border border-warning bg-warning/10 p-2">{a}</p>
            ))}
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {!editar && (
          <>
            <button formAction={crearAgenda} className={`${boton} bg-primary text-primary-foreground hover:opacity-90`}>
              Guardar
            </button>
            <button
              formAction="/agenda/nueva"
              formMethod="get"
              name="previsualizar"
              value="1"
              className={`${boton} inline-flex items-center gap-1 border bg-card hover:bg-accent`}
            >
              <CalendarSearch className="h-4 w-4" /> Previsualizar repetición
            </button>
          </>
        )}

        {editar && !edicion?.repetida && (
          <button formAction={editarAgenda.bind(null, "solo")} className={`${boton} bg-primary text-primary-foreground hover:opacity-90`}>
            Guardar cambios
          </button>
        )}
        {editar && edicion?.repetida && (
          <>
            <button formAction={editarAgenda.bind(null, "solo")} className={`${boton} border bg-card hover:bg-accent`}>
              Solo esta
            </button>
            <button formAction={editarAgenda.bind(null, "futuras")} className={`${boton} bg-primary text-primary-foreground hover:opacity-90`}>
              Esta y las futuras
            </button>
            <button formAction={editarAgenda.bind(null, "todas")} className={`${boton} bg-primary text-primary-foreground hover:opacity-90`}>
              Toda la programación
            </button>
          </>
        )}

        <Link href={cancelarHref} className={`${boton} border bg-card hover:bg-accent`}>
          Cancelar
        </Link>
      </div>
      {editar && edicion?.repetida && (
        <p className="text-xs text-muted-foreground">
          «Esta y las futuras» y «Toda la programación» solo modifican las visitas o actividades <strong>programadas</strong>
          {" "}sin registros (hallazgos o productos) desde esta fecha (futuras) o desde hoy (toda). No tocan las realizadas.
        </p>
      )}
    </form>
  );
}
