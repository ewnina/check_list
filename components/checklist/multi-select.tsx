"use client";

import { useMemo } from "react";
import { X } from "lucide-react";
import { Combobox, type OpcionCombo } from "./combobox";

type Valor = string | number;

/** Selección múltiple con autocompletado: lo elegido queda como chips que se pueden quitar. */
export function MultiSelect({
  etiqueta,
  opciones,
  valores,
  onCambio,
  placeholder = "Escribe para buscar...",
  libre = false,
  requerido = false,
  deshabilitado = false,
  error,
  acciones,
}: {
  etiqueta: string;
  opciones: OpcionCombo[];
  valores: Valor[];
  onCambio: (valores: Valor[]) => void;
  placeholder?: string;
  /** Permite agregar textos que no están en la lista (los valores son entonces el propio texto). */
  libre?: boolean;
  requerido?: boolean;
  deshabilitado?: boolean;
  error?: string;
  acciones?: React.ReactNode;
}) {
  const disponibles = useMemo(() => opciones.filter((o) => !valores.includes(o.valor)), [opciones, valores]);
  const textoDe = (v: Valor) => opciones.find((o) => o.valor === v)?.texto ?? String(v);

  function agregarLibre(texto: string) {
    const t = texto.trim();
    if (!t || valores.some((v) => String(v).toLowerCase() === t.toLowerCase())) return;
    onCambio([...valores, t]);
  }

  return (
    <div className="flex flex-col gap-2">
      <Combobox
        etiqueta={etiqueta}
        opciones={disponibles}
        valor={null}
        onCambio={(v) => onCambio([...valores, v])}
        onTextoLibre={libre ? agregarLibre : undefined}
        placeholder={valores.length ? "Agregar otro..." : placeholder}
        deshabilitado={deshabilitado}
        error={error}
        requerido={requerido}
      />
      {(valores.length > 0 || acciones) && (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-medium">
              {valores.length} {valores.length === 1 ? "seleccionado" : "seleccionados"}
            </span>
            {acciones}
          </div>
          {valores.length > 0 && (
            <ul className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
              {valores.map((v) => (
                <li key={String(v)} className="flex items-center gap-1 rounded bg-brand/30 px-2 py-1 text-xs">
                  <span>{textoDe(v)}</span>
                  {!deshabilitado && (
                    <button
                      type="button"
                      onClick={() => onCambio(valores.filter((x) => x !== v))}
                      aria-label={`Quitar ${textoDe(v)}`}
                      title="Quitar"
                      className="cursor-pointer rounded p-0.5 hover:bg-danger/20"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
