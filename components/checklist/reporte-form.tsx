"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { crearReporteChecklist } from "@/app/(app)/reportes/checklist/acciones";
import type { OpcionSede } from "@/lib/checklist-datos";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { Combobox, type OpcionCombo } from "./combobox";
import { MultiSelect } from "./multi-select";

const campo = "h-11 w-full rounded border bg-card px-3 disabled:cursor-not-allowed disabled:bg-muted";

export function ReporteForm({
  sedes,
  supervisores,
  aplicadores,
  receptores,
  desde,
  hasta,
}: {
  sedes: OpcionSede[];
  supervisores: OpcionCombo[];
  aplicadores: OpcionCombo[];
  receptores: OpcionCombo[];
  desde: string;
  hasta: string;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [clienteId, setClienteId] = useState<number | null>(null);
  const [sedeIds, setSedeIds] = useState<number[]>([]);
  const [departamento, setDepartamento] = useState("");
  const [receptoresSel, setReceptoresSel] = useState<(string | number)[]>([]);
  const [supervisoresSel, setSupervisoresSel] = useState<(string | number)[]>([]);
  const [aplicadoresSel, setAplicadoresSel] = useState<(string | number)[]>([]);
  const [fechas, setFechas] = useState({ desde, hasta });

  const clientes = useMemo<OpcionCombo[]>(() => {
    const mapa = new Map<number, string>();
    for (const s of sedes) if (s.clienteId !== null) mapa.set(s.clienteId, s.clienteNombre);
    return [...mapa].map(([valor, texto]) => ({ valor, texto })).sort((a, b) => a.texto.localeCompare(b.texto, "es"));
  }, [sedes]);

  const disponibles = useMemo<OpcionCombo[]>(
    () =>
      clienteId === null
        ? []
        : sedes.filter((s) => s.clienteId === clienteId).map((s) => ({ valor: s.valor, texto: s.sede })),
    [sedes, clienteId],
  );

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (clienteId === null) return setError("Selecciona el cliente.");
    if (!sedeIds.length) return setError("Selecciona al menos una sede.");
    if (!fechas.desde || !fechas.hasta) return setError("Indica el rango de fechas.");
    if (fechas.hasta < fechas.desde) return setError("La fecha final no puede ser anterior a la inicial.");

    iniciar(async () => {
      const r = await crearReporteChecklist({
        cliente_id: clienteId,
        departamento,
        desde: fechas.desde,
        hasta: fechas.hasta,
        receptores: receptoresSel,
        supervisores: supervisoresSel,
        aplicadores: aplicadoresSel,
        sede_ids: sedeIds,
      });
      if (!r.ok) return setError(r.mensaje);
      router.push(`/reportes/checklist/${r.id}`);
    });
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <Card titulo="Información general">
        <div className="grid gap-4 sm:grid-cols-2">
          <Combobox
            etiqueta="Cliente"
            opciones={clientes}
            valor={clienteId}
            onCambio={(v) => {
              const nuevo = Number(v);
              if (nuevo === clienteId) return;
              setClienteId(nuevo);
              setSedeIds([]);
            }}
            placeholder="Escribe para buscar..."
            deshabilitado={pendiente}
          />
          <label className="flex flex-col gap-1 text-sm font-medium">
            Departamento
            <input
              value={departamento}
              onChange={(e) => setDepartamento(e.target.value)}
              maxLength={120}
              disabled={pendiente}
              className={campo}
            />
          </label>

          <div className="sm:col-span-2">
            <MultiSelect
              etiqueta="Sedes (ubicación)"
              opciones={disponibles}
              valores={sedeIds}
              onCambio={(v) => setSedeIds(v as number[])}
              placeholder={clienteId === null ? "Primero elige el cliente" : "Escribe para buscar..."}
              requerido
              deshabilitado={pendiente || clienteId === null}
              acciones={
                clienteId !== null &&
                sedeIds.length < disponibles.length && (
                  <button
                    type="button"
                    onClick={() => setSedeIds(disponibles.map((s) => s.valor as number))}
                    className="cursor-pointer text-primary hover:underline"
                  >
                    Agregar todas las del cliente ({disponibles.length})
                  </button>
                )
              }
            />
          </div>

          <MultiSelect
            etiqueta="Personal receptor del servicio"
            opciones={receptores}
            valores={receptoresSel}
            onCambio={setReceptoresSel}
            libre
            placeholder="Escribe un nombre o elige del historial"
            deshabilitado={pendiente}
          />
          <MultiSelect
            etiqueta="Supervisores técnicos"
            opciones={supervisores}
            valores={supervisoresSel}
            onCambio={setSupervisoresSel}
            deshabilitado={pendiente}
          />
          <MultiSelect
            etiqueta="Técnicos aplicadores"
            opciones={aplicadores}
            valores={aplicadoresSel}
            onCambio={setAplicadoresSel}
            deshabilitado={pendiente}
          />

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Desde
              <input
                type="date"
                value={fechas.desde}
                onChange={(e) => setFechas((f) => ({ ...f, desde: e.target.value }))}
                disabled={pendiente}
                className={campo}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Hasta
              <input
                type="date"
                value={fechas.hasta}
                onChange={(e) => setFechas((f) => ({ ...f, hasta: e.target.value }))}
                disabled={pendiente}
                className={campo}
              />
            </label>
          </div>
        </div>
      </Card>

      <AvisoError mensaje={error ?? undefined} />

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pendiente}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded bg-primary px-5 text-sm text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <FileText className="h-4 w-4" /> {pendiente ? "Generando..." : "Generar reporte"}
        </button>
      </div>
    </form>
  );
}
