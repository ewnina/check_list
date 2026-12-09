"use client";

import { Trash2 } from "lucide-react";

export function BotonEliminarArea({
  accion,
  areaId,
  nombre,
}: {
  accion: (formData: FormData) => void | Promise<void>;
  areaId: number;
  nombre: string;
}) {
  return (
    <button
      type="submit"
      formAction={accion}
      formNoValidate
      name="area_id"
      value={areaId}
      title={`Eliminar el área ${nombre}`}
      aria-label={`Eliminar el área ${nombre}`}
      onClick={(e) => {
        if (!window.confirm(`¿Eliminar el área "${nombre}"? Se borrarán sus respuestas en esta evaluación.`)) {
          e.preventDefault();
        }
      }}
      className="cursor-pointer rounded p-1.5 text-danger hover:bg-danger/10"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );
}
