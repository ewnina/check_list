"use client";

import { useMemo, useState } from "react";
import type { OpcionSede } from "@/lib/checklist-datos";
import { Combobox, type OpcionCombo } from "@/components/checklist/combobox";
import { MultiSelect } from "@/components/checklist/multi-select";

/** Cliente y sedes de un check list programado: envía `cliente_id` y una `sedes` por cada sede elegida. */
export function SelectorSedesCliente({
  sedes,
  clienteInicial,
  sedesIniciales,
}: {
  sedes: OpcionSede[];
  clienteInicial: number | null;
  sedesIniciales: number[];
}) {
  const [clienteId, setClienteId] = useState<number | null>(clienteInicial);
  const [sedeIds, setSedeIds] = useState<number[]>(sedesIniciales);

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

  return (
    <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
      {clienteId !== null && <input type="hidden" name="cliente_id" value={clienteId} />}
      {sedeIds.map((id) => (
        <input key={id} type="hidden" name="sedes" value={id} />
      ))}

      <Combobox
        etiqueta="Cliente (solo para check list)"
        opciones={clientes}
        valor={clienteId}
        onCambio={(v) => {
          const nuevo = Number(v);
          if (nuevo === clienteId) return;
          setClienteId(nuevo);
          setSedeIds([]);
        }}
        placeholder="Escribe para buscar..."
        requerido={false}
      />
      <MultiSelect
        etiqueta="Sedes del check list"
        opciones={disponibles}
        valores={sedeIds}
        onCambio={(v) => setSedeIds(v as number[])}
        placeholder={clienteId === null ? "Primero elige el cliente" : "Escribe para buscar..."}
        deshabilitado={clienteId === null}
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
  );
}
