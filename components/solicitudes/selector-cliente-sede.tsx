"use client";

import { useMemo, useState } from "react";
import type { OpcionSede } from "@/lib/checklist-datos";
import { Combobox, type OpcionCombo } from "@/components/checklist/combobox";

/**
 * Cliente (autocomplete) y sede de una solicitud. Los empleados eligen primero el cliente y luego una de sus sedes;
 * un usuario cliente solo ve las sedes de su empresa. Envía `sede_id`.
 */
export function SelectorClienteSede({ sedes, conCliente }: { sedes: OpcionSede[]; conCliente: boolean }) {
  const [clienteId, setClienteId] = useState<number | null>(() => (conCliente ? null : (sedes[0]?.clienteId ?? null)));
  const [sedeId, setSedeId] = useState<number | null>(null);

  const clientes = useMemo<OpcionCombo[]>(() => {
    const mapa = new Map<number, string>();
    for (const s of sedes) if (s.clienteId !== null) mapa.set(s.clienteId, s.clienteNombre);
    return [...mapa].map(([valor, texto]) => ({ valor, texto })).sort((a, b) => a.texto.localeCompare(b.texto, "es"));
  }, [sedes]);

  const disponibles = useMemo<OpcionCombo[]>(
    () => sedes.filter((s) => clienteId === null || s.clienteId === clienteId).map((s) => ({ valor: s.valor, texto: s.sede })),
    [sedes, clienteId],
  );

  return (
    <div className={conCliente ? "grid gap-4 sm:grid-cols-2" : ""}>
      {/* Campo oculto obligatorio: el navegador impide enviar sin sede. */}
      <input name="sede_id" value={sedeId ?? ""} onChange={() => {}} required tabIndex={-1} aria-hidden className="sr-only" />

      {conCliente && (
        <Combobox
          etiqueta="Cliente"
          opciones={clientes}
          valor={clienteId}
          onCambio={(v) => {
            const nuevo = Number(v);
            if (nuevo === clienteId) return;
            setClienteId(nuevo);
            setSedeId(null);
          }}
          placeholder="Escribe para buscar..."
        />
      )}
      <Combobox
        etiqueta="Sede / ubicación"
        opciones={disponibles}
        valor={sedeId}
        onCambio={(v) => setSedeId(Number(v))}
        placeholder={conCliente && clienteId === null ? "Primero elige el cliente" : "Escribe para buscar..."}
        deshabilitado={conCliente && clienteId === null}
      />
    </div>
  );
}
