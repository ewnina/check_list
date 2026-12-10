import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Save } from "lucide-react";
import { requireRol, type Rol } from "@/lib/auth";
import {
  hayFiltros as hayFiltrosDe,
  hrefLista,
  leerBase,
  mensajeVacio,
  rangoFilas,
  uno,
  type Params,
} from "@/lib/listas";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { TablaDatos, type Columna } from "@/components/layout/tabla";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { actualizarUsuario } from "./acciones";
import { crearInvitacion, eliminarInvitacion } from "./invitaciones";

const RUTA = "/admin/usuarios";
const entrada = "w-full min-w-32 rounded border bg-card px-2 py-1.5";

const ROLES: { valor: Rol; texto: string }[] = [
  { valor: "admin", texto: "Administrador" },
  { valor: "supervisor", texto: "Supervisor" },
  { valor: "tecnico", texto: "Técnico" },
  { valor: "cliente", texto: "Cliente" },
];

async function Lista({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const error_ = uno(sp.error);
  const b = leerBase(sp);
  const rol = ROLES.some((r) => r.valor === uno(sp.rol)) ? uno(sp.rol) : "";
  const { supabase, user } = await requireRol("admin");
  const filas = rangoFilas(b);

  let consulta = supabase
    .from("perfiles")
    .select("id, nombre, rol, cliente_id, telefono", { count: "exact" })
    .order("nombre")
    .range(filas.desde, filas.hasta);
  if (rol) consulta = consulta.eq("rol", rol);
  if (b.q) consulta = consulta.ilike("nombre", `%${b.q}%`);

  const [{ data: usuarios, count, error }, { data: clientes }, { count: sinEmpresa }, { data: supers }] = await Promise.all([
    consulta,
    supabase.from("clientes").select("id, nombre").order("nombre"),
    supabase.from("perfiles").select("id", { count: "exact", head: true }).eq("rol", "cliente").is("cliente_id", null),
    supabase.from("perfiles").select("id").eq("es_superusuario", true),
  ]);
  const superIds = new Set((supers ?? []).map((p: any) => p.id));
  const soySuper = superIds.has(user.id);
  const h = await headers();
  const enlaceRegistro = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}/auth/sign-up`;
  const correoInvitacion = (email: string) => {
    const asunto = "Invitación a Cleanerfumi";
    const cuerpo = `Hola,\n\nTe invitamos a usar la plataforma de Cleanerfumi.\nCrea tu cuenta en: ${enlaceRegistro}\nUsa exactamente este correo: ${email}\n\nSaludos,\nCleanerfumi`;
    return `mailto:${email}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
  };
  const { data: invitaciones } = soySuper
    ? await supabase
        .from("invitaciones")
        .select("id, email, nombre, rol, clientes(nombre)")
        .is("usada_at", null)
        .order("id", { ascending: false })
    : { data: [] as any[] };

  const href = (n: number) => hrefLista(RUTA, b, { rol }, n);
  if (error?.code === "PGRST103") redirect(href(1));
  if (error) {
    console.error("[usuarios/lista]", error.message);
    throw new Error("No se pudieron cargar los usuarios.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [rol]);
  const idForm = (id: string) => `usuario-${id}`;

  const columnas: Columna<any>[] = [
    {
      titulo: "Nombre",
      celda: (u) => (
        <label className="flex flex-col gap-0.5">
          {(u.id === user.id || superIds.has(u.id)) && (
            <span className="text-xs text-muted-foreground">
              {[u.id === user.id && "tú", superIds.has(u.id) && "superusuario"].filter(Boolean).join(" · ")}
            </span>
          )}
          <input form={idForm(u.id)} name="nombre" required defaultValue={u.nombre} className={entrada} aria-label="Nombre" />
        </label>
      ),
    },
    {
      titulo: "Teléfono",
      desde: "md",
      celda: (u) => (
        <input form={idForm(u.id)} name="telefono" type="tel" defaultValue={u.telefono ?? ""} className={entrada} aria-label="Teléfono" />
      ),
    },
    {
      titulo: "Rol",
      celda: (u) =>
        u.id === user.id ? (
          <>
            <input form={idForm(u.id)} type="hidden" name="rol" value="admin" />
            <select disabled defaultValue="admin" className={`${entrada} bg-muted`} aria-label="Rol">
              <option value="admin">Administrador</option>
            </select>
          </>
        ) : (
          <select form={idForm(u.id)} name="rol" defaultValue={u.rol} className={entrada} aria-label="Rol">
            {ROLES.map((r) => (
              <option key={r.valor} value={r.valor}>{r.texto}</option>
            ))}
          </select>
        ),
    },
    {
      titulo: "Empresa (solo cliente)",
      desde: "sm",
      celda: (u) => (
        <select form={idForm(u.id)} name="cliente_id" defaultValue={u.cliente_id ?? ""} className={entrada} aria-label="Empresa">
          <option value="">— Sin empresa —</option>
          {clientes?.map((c: any) => (
            <option key={c.id} value={c.id}>{c.nombre}</option>
          ))}
        </select>
      ),
    },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (u) => (
        <form id={idForm(u.id)} action={actualizarUsuario} className="flex justify-end">
          <input type="hidden" name="perfil_id" value={u.id} />
          <button
            title={`Guardar cambios de ${u.nombre}`}
            aria-label={`Guardar cambios de ${u.nombre}`}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded text-primary hover:bg-primary/10"
          >
            <Save className="h-4 w-4" />
          </button>
        </form>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo="Usuarios y roles"
        subtitulo="Solo pueden registrarse los correos invitados por un superusuario. Aquí ajustas el rol de quienes ya tienen cuenta."
        migas={[{ texto: "Administración" }, { texto: "Usuarios y roles" }]}
      />

      <AvisoError mensaje={error_} />

      {soySuper ? (
        <Card titulo="Invitar usuario (solo superusuario)">
          <form action={crearInvitacion} className="flex flex-wrap items-end gap-3 text-sm">
            <label className="flex min-w-48 flex-1 flex-col gap-1">
              Correo
              <input name="email" type="email" required maxLength={200} className={entrada} />
            </label>
            <label className="flex min-w-40 flex-col gap-1">
              Nombre (opcional)
              <input name="nombre" maxLength={120} className={entrada} />
            </label>
            <label className="flex flex-col gap-1">
              Rol
              <select name="rol" defaultValue="cliente" className={entrada}>
                {ROLES.map((r) => (
                  <option key={r.valor} value={r.valor}>{r.texto}</option>
                ))}
              </select>
            </label>
            <label className="flex min-w-40 flex-col gap-1">
              Empresa (solo cliente)
              <select name="cliente_id" defaultValue="" className={entrada}>
                <option value="">— Sin empresa —</option>
                {clientes?.map((c: any) => (
                  <option key={c.id} value={c.id}>{c.nombre}</option>
                ))}
              </select>
            </label>
            <button className="cursor-pointer rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">
              Invitar
            </button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">
            Invitar solo autoriza el correo; la app no envía ningún mensaje. Usa «Enviar por correo» para avisar a la persona: debe crear su cuenta en /auth/sign-up con ese mismo correo y recibirá el rol y la empresa indicados.
          </p>

          {!!invitaciones?.length && (
            <ul className="mt-4 divide-y text-sm">
              {invitaciones.map((i: any) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="font-medium">{i.email}</span>
                    <span className="block text-xs text-muted-foreground">
                      {ROLES.find((r) => r.valor === i.rol)?.texto}
                      {i.clientes?.nombre ? ` · ${i.clientes.nombre}` : ""} · pendiente de registro
                    </span>
                  </span>
                  <div className="flex items-center gap-3">
                    <a href={correoInvitacion(i.email)} className="cursor-pointer text-primary hover:underline">
                      Enviar por correo
                    </a>
                    <form action={eliminarInvitacion}>
                      <input type="hidden" name="invitacion_id" value={i.id} />
                      <button className="cursor-pointer text-danger hover:underline">Quitar</button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : (
        <p className="rounded border bg-card p-3 text-sm text-muted-foreground">
          Para dar de alta usuarios nuevos pide a un superusuario que los invite.
        </p>
      )}

      {!!sinEmpresa && (
        <p className="rounded border border-warning bg-warning/10 p-3 text-sm">
          {sinEmpresa} {sinEmpresa === 1 ? "usuario cliente no tiene" : "usuarios cliente no tienen"} empresa asignada y no{" "}
          {sinEmpresa === 1 ? "puede" : "pueden"} crear solicitudes.
        </p>
      )}

      <FiltrosLista
        q={{ valor: b.q, placeholder: "Nombre" }}
        selects={[{ nombre: "rol", etiqueta: "Rol", valor: rol, opciones: ROLES.map((r) => ({ valor: r.valor, texto: r.texto })) }]}
        por={b.por}
        hayFiltros={conFiltros}
        limpiarHref={RUTA}
      />

      <div className="flex flex-col gap-3">
        <TablaDatos
          columnas={columnas}
          filas={usuarios ?? []}
          clave={(u: any) => u.id}
          vacio={mensajeVacio("usuarios", b, conFiltros)}
          minAncho="44rem"
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function UsuariosPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista searchParams={searchParams} />
    </Suspense>
  );
}
