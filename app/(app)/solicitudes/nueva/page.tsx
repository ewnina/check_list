import { Suspense } from "react";
import { requireSesion } from "@/lib/auth";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { crearSolicitud } from "../acciones";

const campo = "border rounded px-3 py-2 bg-card w-full";
const aviso = "rounded border border-warning bg-warning/10 p-3 text-sm";

async function Formulario() {
  const { supabase, perfil, esEmpleado } = await requireSesion();

  // Empleados ven todas las sedes; un cliente solo las de su empresa (RLS)
  const { data: sedes } = await supabase
    .from("sedes")
    .select("id, nombre, clientes(nombre)")
    .order("nombre");

  const { data: plagas } = await supabase
    .from("plagas")
    .select("id, nombre")
    .eq("activa", true)
    .order("nombre");

  if (!esEmpleado && !perfil.cliente_id) {
    return (
      <p className={aviso}>
        Tu usuario todavía no está asociado a una empresa cliente. Pide al
        administrador que te asigne una.
      </p>
    );
  }

  if (!sedes?.length) {
    return <p className={aviso}>No hay sedes registradas. Primero crea un cliente y sus sedes.</p>;
  }

  return (
    <form action={crearSolicitud} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Sede / ubicación *
        <select name="sede_id" required className={campo}>
          {sedes.map((s: any) => (
            <option key={s.id} value={s.id}>
              {esEmpleado ? `${s.clientes?.nombre} — ` : ""}
              {s.nombre}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm">
        ¿Qué problema tienen? *
        <textarea
          name="descripcion"
          required
          rows={3}
          className={campo}
          placeholder="Ej: presencia de cucarachas en cocina y comedor"
        />
      </label>

      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-1">Plagas observadas</legend>
        {!!plagas?.length && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {plagas.map((p: any) => (
              <label key={p.id} className="flex items-center gap-2 rounded border bg-card px-3 py-2">
                <input type="checkbox" name="plagas_cat" value={p.nombre} />
                {p.nombre}
              </label>
            ))}
          </div>
        )}
        <input name="plagas_otras" className={campo} placeholder="Otras plagas (opcional)" />
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          Frecuencia
          <select name="frecuencia" className={campo} defaultValue="Única">
            <option>Única</option>
            <option>Semanal</option>
            <option>Quincenal</option>
            <option>Mensual</option>
            <option>Semanal-Mensual</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Fecha preferida
          <input type="date" name="fecha_preferida" className={campo} />
        </label>
      </div>

      <button className="self-start rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">
        Enviar solicitud
      </button>
    </form>
  );
}

export default function NuevaSolicitudPage() {
  return (
    <>
      <ContentHeader
        titulo="Nueva solicitud de servicio"
        migas={[{ texto: "Solicitudes", href: "/solicitudes" }, { texto: "Nueva" }]}
      />
      <Card>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
          <Formulario />
        </Suspense>
      </Card>
    </>
  );
}
