"use client";

import { Trash2 } from "lucide-react";

/** Botón de eliminar con ícono de papelera: pide confirmación y envía `campo=id` a la acción del servidor. */
export function BotonEliminar({
  accion,
  campo,
  id,
  titulo,
  confirmacion,
  conTexto = false,
}: {
  accion: (formData: FormData) => void | Promise<void>;
  campo: string;
  id: number;
  titulo: string;
  confirmacion: string;
  conTexto?: boolean;
}) {
  return (
    <form action={accion} className="inline-flex">
      <input type="hidden" name={campo} value={id} />
      <button
        type="submit"
        title={titulo}
        aria-label={titulo}
        onClick={(e) => {
          if (!window.confirm(confirmacion)) e.preventDefault();
        }}
        className={
          conTexto
            ? "inline-flex cursor-pointer items-center gap-1 rounded border border-danger px-4 py-2 text-sm text-danger hover:bg-danger/10"
            : "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded text-danger hover:bg-danger/10"
        }
      >
        <Trash2 className="h-4 w-4" />
        {conTexto && "Eliminar"}
      </button>
    </form>
  );
}
