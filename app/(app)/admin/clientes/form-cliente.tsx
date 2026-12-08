const campo = "border rounded px-3 py-2 bg-card w-full";

type Cliente = {
  id: number;
  nombre: string;
  rnc: string | null;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
};

export function FormCliente({
  cliente,
  accion,
  etiquetaBoton,
}: {
  cliente?: Cliente;
  accion: (formData: FormData) => Promise<void>;
  etiquetaBoton: string;
}) {
  return (
    <form action={accion} className="grid gap-4 sm:grid-cols-2">
      {cliente && <input type="hidden" name="cliente_id" value={cliente.id} />}

      <label className="flex flex-col gap-1 text-sm sm:col-span-2">
        Nombre de la empresa *
        <input name="nombre" required defaultValue={cliente?.nombre} className={campo} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        RNC
        <input
          name="rnc"
          defaultValue={cliente?.rnc ?? ""}
          inputMode="numeric"
          placeholder="9 u 11 dígitos"
          className={campo}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Contacto
        <input name="contacto" defaultValue={cliente?.contacto ?? ""} className={campo} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Teléfono
        <input name="telefono" type="tel" defaultValue={cliente?.telefono ?? ""} className={campo} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Correo electrónico
        <input name="email" type="email" defaultValue={cliente?.email ?? ""} className={campo} />
      </label>
      <label className="flex flex-col gap-1 text-sm sm:col-span-2">
        Dirección
        <input name="direccion" defaultValue={cliente?.direccion ?? ""} className={campo} />
      </label>

      <div className="sm:col-span-2">
        <button className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90">
          {etiquetaBoton}
        </button>
      </div>
    </form>
  );
}
