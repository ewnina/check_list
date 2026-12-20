import type { OpcionVinculo } from "@/lib/vinculos";

/** <SelectorVinculo nombre="solicitud_id" opciones={OpcionVinculo[]} valor={id | null} /> → select de servidor con «Sin asociar»; envía "" para quitar el vínculo. */
export function SelectorVinculo({
  nombre,
  opciones,
  valor,
  className = "w-full rounded border bg-card px-3 py-2",
}: {
  nombre: string;
  opciones: OpcionVinculo[];
  valor?: number | null;
  className?: string;
}) {
  return (
    <select name={nombre} defaultValue={valor ?? ""} className={className}>
      <option value="">Sin asociar</option>
      {opciones.map((o) => (
        <option key={o.id} value={o.id}>
          {o.etiqueta}
        </option>
      ))}
    </select>
  );
}
