"use client";

import { Trash2 } from "lucide-react";
import { eliminarReporteChecklist } from "@/app/(app)/reportes/checklist/acciones";

/** Eliminar un reporte guardado: pide confirmación antes de enviar el formulario. */
export function BotonEliminarReporte({ id, cliente, conTexto = false }: { id: number; cliente: string; conTexto?: boolean }) {
  const titulo = `Eliminar el reporte #${id}`;
  return (
    <form action={eliminarReporteChecklist} className="inline-flex">
      <input type="hidden" name="reporte_id" value={id} />
      <button
        type="submit"
        title={titulo}
        aria-label={titulo}
        onClick={(e) => {
          if (
            !window.confirm(
              `¿Eliminar el reporte #${id} de ${cliente}?\n\nSe borrará el reporte guardado. Los check list no se afectan.\nEsta acción no se puede deshacer.`,
            )
          ) {
            e.preventDefault();
          }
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
