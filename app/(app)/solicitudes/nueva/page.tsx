import { Suspense } from "react";
import { getSesion } from "@/lib/fumi";
import { crearSolicitud } from "../acciones";

const campo = "border rounded px-3 py-2 bg-background w-full";

async function Formulario() {
  const { supabase, perfil, esEmpleado } = await getSesion();

  // Empleados ven todas las sedes; un cliente solo las de su empresa (RLS)
  const { data: sedes } = await supabase
    .from("sedes")
    .select("id, nombre, clientes(nombre)")
    .order("nombre");

  if (!esEmpleado && !perfil?.cliente_id) {
    return (
      <p className="text-sm bg-yellow-50 border border-yellow-200 rounded p-3">
        Tu usuario todavía no está asociado a una empresa cliente. Pide al
        administrador que te asigne una.
      </p>
    );
  }

  if (!sedes?.length) {
    return (
      <p className="text-sm bg-yellow-50 border border-yellow-200 rounded p-3">
        No hay sedes registradas. Primero crea un cliente y sus sedes.
      </p>
    );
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

      <label className="flex flex-col gap-1 text-sm">
        Plagas
        <input name="plagas" className={campo} placeholder="Cucarachas, roedores, mosquitos..." />
      </label>

      <div className="grid sm:grid-cols-2 gap-4">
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

      <button className="bg-primary text-primary-foreground rounded px-4 py-2 self-start">
        Enviar solicitud
      </button>
    </form>
  );
}

export default function NuevaSolicitudPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Nueva solicitud de servicio</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
        <Formulario />
      </Suspense>
    </>
  );
}
