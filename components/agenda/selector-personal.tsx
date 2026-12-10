const ROLES: Record<string, string> = { admin: "Administrador", supervisor: "Supervisor", tecnico: "Técnico" };

export function SelectorPersonal({
  perfiles,
  seleccionados,
}: {
  perfiles: { id: string; nombre: string; rol: string }[];
  seleccionados: string[];
}) {
  return (
    <fieldset className="flex flex-col gap-2 text-sm">
      <legend className="mb-1 font-medium">Personal asignado</legend>
      {!perfiles.length ? (
        <p className="text-muted-foreground">No hay personal registrado.</p>
      ) : (
        <ul className="grid max-h-56 gap-1 overflow-y-auto rounded border bg-card p-2 sm:grid-cols-2">
          {perfiles.map((p) => (
            <li key={p.id}>
              <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-accent">
                <input type="checkbox" name="personal" value={p.id} defaultChecked={seleccionados.includes(p.id)} />
                <span>
                  {p.nombre}
                  <span className="ml-1 text-xs text-muted-foreground">({ROLES[p.rol] ?? p.rol})</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
