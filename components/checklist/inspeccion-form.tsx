"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Save, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { guardarInspeccion } from "@/app/(app)/checklist/acciones";
import { comprimirImagen } from "@/lib/imagen-cliente";
import {
  MAX_FOTOS_ITEM,
  cumplimiento,
  fechaDe,
  fechaHoraDe,
  horaDe,
  progreso,
  validarInspeccion,
  type DatosInspeccion,
  type ErrorInspeccion,
  type FirmaForm,
  type ItemForm,
} from "@/lib/checklist";
import type { OpcionSede } from "@/lib/checklist-datos";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { AreaSection } from "./area-section";
import { Combobox, type OpcionCombo } from "./combobox";
import { SignaturePad } from "./signature-pad";

type Rol = "realizo" | "recibio";
type Vistas = Record<Rol, string | null>;

const campoTexto = "h-11 w-full rounded border bg-card px-3 disabled:cursor-not-allowed disabled:bg-muted";

export function InspeccionForm({
  inspeccionId,
  numero,
  inicial,
  sedes,
  lideres,
  fechaHora,
  firmaUrls,
  fotoUrls = {},
  soloLectura = false,
  solicitudId = null,
}: {
  inspeccionId: number | null;
  numero: string | null;
  inicial: DatosInspeccion;
  sedes: OpcionSede[];
  lideres: OpcionCombo[];
  fechaHora: string | null;
  firmaUrls: Vistas;
  fotoUrls?: Record<string, string>;
  soloLectura?: boolean;
  /** Solicitud de origen (solo al crear): el check list queda asociado a ella. */
  solicitudId?: number | null;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [datos, setDatos] = useState<DatosInspeccion>(inicial);
  const [abiertas, setAbiertas] = useState<boolean[]>(() => inicial.areas.map(() => false));
  const [errores, setErrores] = useState<ErrorInspeccion[]>([]);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [vistas, setVistas] = useState<Vistas>(firmaUrls);
  const [subiendo, setSubiendo] = useState<Rol | null>(null);
  const [urlsFotos, setUrlsFotos] = useState<Record<string, string>>(fotoUrls);
  const [subiendoFoto, setSubiendoFoto] = useState<string | null>(null);
  const [errorFoto, setErrorFoto] = useState<{ clave: string; texto: string } | null>(null);
  const [ahora, setAhora] = useState<string | null>(fechaHora);
  const [clienteId, setClienteId] = useState<number | null>(
    () => sedes.find((s) => s.valor === inicial.sede_ids[0])?.clienteId ?? null,
  );

  const clientes = useMemo<OpcionCombo[]>(() => {
    const mapa = new Map<number, string>();
    for (const s of sedes) if (s.clienteId !== null) mapa.set(s.clienteId, s.clienteNombre);
    return [...mapa].map(([valor, texto]) => ({ valor, texto })).sort((a, b) => a.texto.localeCompare(b.texto, "es"));
  }, [sedes]);
  const sedesDisponibles = useMemo<OpcionCombo[]>(
    () =>
      sedes
        .filter((s) => !datos.sede_ids.includes(s.valor as number) && (clienteId === null || s.clienteId === clienteId))
        .map((s) => (clienteId === null ? s : { valor: s.valor, texto: s.sede })),
    [sedes, clienteId, datos.sede_ids],
  );

  function cambiarSedes(ids: number[]) {
    setDatos((d) => ({
      ...d,
      sede_ids: ids,
      areas: ids[0] === d.sede_ids[0] ? d.areas : d.areas.map((a) => ({ ...a, area_id: null })),
    }));
  }

  useEffect(() => {
    if (!fechaHora) setAhora(new Date().toISOString());
  }, [fechaHora]);

  const { completas, total } = progreso(datos.areas);
  const pct = cumplimiento(datos.areas);
  const bloqueado = soloLectura || pendiente;
  const errorDe = (campo: string) => errores.find((e) => e.area === null && e.campo === campo)?.mensaje;

  function cambiarItem(area: number, item: number, cambio: Partial<ItemForm>) {
    setDatos((d) => ({
      ...d,
      areas: d.areas.map((a, i) =>
        i !== area ? a : { ...a, items: a.items.map((it, j) => (j === item ? { ...it, ...cambio } : it)) },
      ),
    }));
  }

  async function agregarFotos(area: number, item: number, archivos: File[]) {
    const actuales = datos.areas[area].items[item].fotos;
    const permitidas = archivos.slice(0, MAX_FOTOS_ITEM - actuales.length);
    if (!permitidas.length) return;
    setSubiendoFoto(`${area}-${item}`);
    setErrorFoto(null);
    const nuevas: string[] = [];
    const vistasNuevas: Record<string, string> = {};
    try {
      const carpeta = `checklist_${crypto.randomUUID()}`;
      const supabase = createClient();
      for (const [n, archivo] of permitidas.entries()) {
        const jpg = await comprimirImagen(archivo);
        const ruta = `${carpeta}/foto_${Date.now()}_${n}.jpg`;
        const { error } = await supabase.storage.from("evidencias").upload(ruta, jpg, { contentType: "image/jpeg" });
        if (error) throw error;
        nuevas.push(ruta);
        vistasNuevas[ruta] = URL.createObjectURL(jpg);
      }
    } catch (err) {
      console.error("[checklist/foto]", err);
      setErrorFoto({ clave: `${area}-${item}`, texto: "No se pudo subir la foto. Inténtalo de nuevo o elige otra imagen." });
    }
    setSubiendoFoto(null);
    if (nuevas.length) {
      setUrlsFotos((u) => ({ ...u, ...vistasNuevas }));
      cambiarItem(area, item, { fotos: [...actuales, ...nuevas] });
    }
  }

  function cambiarNoAplica(area: number, valor: boolean) {
    const a = datos.areas[area];
    const conDatos = a.items.some((i) => i.resultado || i.observaciones.trim() || i.recomendaciones.trim() || i.fotos.length);
    if (valor && conDatos && !window.confirm(`Se borrarán las respuestas de «${a.area_nombre}». ¿Continuar?`)) return;
    setDatos((d) => ({
      ...d,
      areas: d.areas.map((x, i) =>
        i !== area
          ? x
          : {
              ...x,
              no_aplica: valor,
              items: valor ? x.items.map((it) => ({ ...it, resultado: null, observaciones: "", recomendaciones: "", fotos: [] })) : x.items,
            },
      ),
    }));
  }

  function cambiarFirma(rol: Rol, cambio: Partial<FirmaForm>) {
    setDatos((d) => ({ ...d, [rol]: { ...d[rol], ...cambio } }));
  }

  async function subirFirma(rol: Rol, png: Blob) {
    setSubiendo(rol);
    setAviso(null);
    const ruta = `checklist_${crypto.randomUUID()}/firma_${rol}_${Date.now()}.png`;
    const { error } = await createClient().storage.from("evidencias").upload(ruta, png, { contentType: "image/png" });
    setSubiendo(null);
    if (error) {
      console.error("[checklist/firma]", error.message);
      setAviso({ tipo: "error", texto: "No se pudo subir la firma. Inténtalo de nuevo." });
      return;
    }
    cambiarFirma(rol, { ruta, at: new Date().toISOString() });
    setVistas((v) => ({ ...v, [rol]: URL.createObjectURL(png) }));
  }

  function borrarFirma(rol: Rol) {
    cambiarFirma(rol, { ruta: null, at: null });
    setVistas((v) => ({ ...v, [rol]: null }));
  }

  function irAlError(e: ErrorInspeccion) {
    let destino = "firmas";
    if (e.area !== null) {
      destino = `area-${e.area}`;
      setAbiertas((a) => a.map((x, i) => (i === e.area ? true : x)));
    } else if (e.campo === "sede" || e.campo === "lider") destino = "encabezado";
    setTimeout(() => document.getElementById(destino)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }

  function guardar(finalizar: boolean) {
    setAviso(null);
    const v = validarInspeccion(datos, finalizar);
    if (!v.ok) {
      setErrores(v.errores);
      setAviso({ tipo: "error", texto: `Revisa el formulario: ${v.errores.length} ${v.errores.length === 1 ? "pendiente" : "pendientes"}.` });
      irAlError(v.errores[0]);
      return;
    }
    setErrores([]);
    iniciar(async () => {
      const r = await guardarInspeccion(inspeccionId, datos, finalizar, solicitudId);
      if (!r.ok) {
        setErrores(r.errores ?? []);
        setAviso({ tipo: "error", texto: r.mensaje });
        if (r.errores?.length) irAlError(r.errores[0]);
        return;
      }
      if (finalizar || inspeccionId === null) {
        router.replace(`/checklist/${r.id}`);
        router.refresh();
      } else {
        setAviso({ tipo: "ok", texto: "Borrador guardado." });
      }
    });
  }

  const barra = (
    <div className="flex items-center gap-3 text-sm" role="status">
      <span className="whitespace-nowrap font-medium">
        {completas}/{total} secciones
      </span>
      <div className="h-2 flex-1 overflow-hidden rounded bg-border" aria-hidden="true">
        <div className="h-full bg-success transition-all" style={{ width: `${total ? (completas / total) * 100 : 0}%` }} />
      </div>
      {pct !== null && <span className="whitespace-nowrap text-muted-foreground">{pct}% Ok</span>}
    </div>
  );

  return (
    <div className={`flex flex-col gap-4 ${soloLectura ? "" : "pb-24"}`}>
      <div id="encabezado" className="scroll-mt-20 md:sticky md:top-14 md:z-10">
        <Card>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Combobox
              etiqueta="Cliente"
              opciones={clientes}
              valor={clienteId}
              onCambio={(v) => {
                const nuevo = Number(v);
                if (nuevo === clienteId) return;
                setClienteId(nuevo);
                cambiarSedes(datos.sede_ids.filter((id) => sedes.find((s) => s.valor === id)?.clienteId === nuevo));
              }}
              placeholder="Todos los clientes"
              deshabilitado={bloqueado}
            />
            <Combobox
              etiqueta="Lugar"
              opciones={sedesDisponibles}
              valor={null}
              onCambio={(v) => {
                const id = Number(v);
                if (clienteId === null) setClienteId(sedes.find((s) => s.valor === id)?.clienteId ?? null);
                cambiarSedes([...datos.sede_ids, id]);
              }}
              placeholder={datos.sede_ids.length ? "Agregar otra sede..." : "Escribe para buscar..."}
              deshabilitado={bloqueado}
              error={errorDe("sede")}
            />
            <Combobox
              etiqueta="Team Líder"
              opciones={lideres}
              valor={datos.team_leader_id}
              onCambio={(v) => setDatos((d) => ({ ...d, team_leader_id: String(v) }))}
              deshabilitado={bloqueado}
              error={errorDe("lider")}
            />
            <label className="flex flex-col gap-1 text-sm font-medium">
              Fecha
              <input readOnly value={ahora ? fechaDe(ahora) : ""} className={campoTexto} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Hora
              <input readOnly value={ahora ? horaDe(ahora) : ""} className={campoTexto} />
            </label>
            {(datos.sede_ids.length > 0 || (!bloqueado && clienteId !== null && sedesDisponibles.length > 0)) && (
              <div className="flex flex-col gap-2 sm:col-span-2 lg:col-span-5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-medium">
                    {datos.sede_ids.length} {datos.sede_ids.length === 1 ? "sede seleccionada" : "sedes seleccionadas"}
                  </span>
                  {!bloqueado && clienteId !== null && sedesDisponibles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => cambiarSedes([...datos.sede_ids, ...sedesDisponibles.map((s) => s.valor as number)])}
                      className="cursor-pointer text-primary hover:underline"
                    >
                      Agregar todas las del cliente ({sedesDisponibles.length})
                    </button>
                  )}
                  {!bloqueado && datos.sede_ids.length > 1 && (
                    <button type="button" onClick={() => cambiarSedes(datos.sede_ids.slice(0, 1))} className="cursor-pointer text-danger hover:underline">
                      Quitar todas menos la primera
                    </button>
                  )}
                </div>
                <ul className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                  {datos.sede_ids.map((id, n) => (
                    <li key={id} className="flex items-center gap-1 rounded bg-brand/30 px-2 py-1 text-xs">
                      <span>
                        {sedes.find((s) => s.valor === id)?.sede ?? "—"}
                        {n === 0 && datos.sede_ids.length > 1 && <span className="ml-1 text-muted-foreground">(principal)</span>}
                      </span>
                      {!bloqueado && (
                        <button
                          type="button"
                          onClick={() => cambiarSedes(datos.sede_ids.filter((x) => x !== id))}
                          aria-label={`Quitar ${sedes.find((s) => s.valor === id)?.sede ?? "sede"}`}
                          title="Quitar"
                          className="cursor-pointer rounded p-0.5 hover:bg-danger/20"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {numero && <p className="mt-2 font-mono text-xs text-muted-foreground">{numero}</p>}
          <div className="mt-3 hidden md:block">{barra}</div>
        </Card>
      </div>
      <div className="sticky top-14 z-10 rounded bg-card px-4 py-2 shadow-card md:hidden">{barra}</div>

      {datos.areas.map((area, i) => (
        <AreaSection
          key={area.tipo_area_id ?? `${area.area_nombre}-${i}`}
          id={`area-${i}`}
          area={area}
          indice={i}
          abierta={abiertas[i] ?? true}
          onAlternar={() => setAbiertas((a) => a.map((x, j) => (j === i ? !x : x)))}
          onCambioItem={(j, c) => cambiarItem(i, j, c)}
          onNoAplica={(v) => cambiarNoAplica(i, v)}
          soloLectura={bloqueado}
          errores={errores}
          fotoUrls={urlsFotos}
          subiendoFoto={subiendoFoto}
          errorFoto={errorFoto?.clave.startsWith(`${i}-`) ? errorFoto : null}
          onAgregarFotos={(j, f) => agregarFotos(i, j, f)}
          onQuitarFoto={(j, r) => cambiarItem(i, j, { fotos: datos.areas[i].items[j].fotos.filter((x) => x !== r) })}
        />
      ))}
      {errorDe("areas") && <p className="text-sm text-danger">{errorDe("areas")}</p>}

      <div id="firmas" className="scroll-mt-40">
        <Card titulo="Firmas">
          <div className="grid gap-6 md:grid-cols-2">
            {(
              [
                ["realizo", "Realizó"],
                ["recibio", "Recibió conforme"],
              ] as [Rol, string][]
            ).map(([rol, titulo]) => (
              <div key={rol} className="flex flex-col gap-3">
                <h3 className="font-semibold">{titulo}</h3>
                <label className="flex flex-col gap-1 text-sm">
                  Nombre del firmante <span className="sr-only">(obligatorio)</span>
                  <input
                    value={datos[rol].nombre}
                    onChange={(e) => cambiarFirma(rol, { nombre: e.target.value })}
                    disabled={bloqueado}
                    maxLength={120}
                    aria-invalid={!!errorDe(rol)}
                    className={campoTexto}
                  />
                </label>
                <SignaturePad
                  titulo={titulo}
                  imagenUrl={datos[rol].ruta ? vistas[rol] : null}
                  onConfirmar={(png) => subirFirma(rol, png)}
                  onBorrar={() => borrarFirma(rol)}
                  deshabilitado={bloqueado}
                  guardando={subiendo === rol}
                />
                <p className="text-xs text-muted-foreground">
                  Fecha y hora de la firma: {datos[rol].at ? fechaHoraDe(datos[rol].at) : "se registra al confirmar la firma"}
                </p>
                {errorDe(rol) && <p className="text-xs text-danger">{errorDe(rol)}</p>}
              </div>
            ))}
          </div>
        </Card>
      </div>

      {aviso?.tipo === "error" && <AvisoError mensaje={aviso.texto} />}
      {aviso?.tipo === "ok" && (
        <p role="status" className="flex items-center gap-2 rounded border border-success bg-success/10 p-3 text-sm">
          <CheckCircle2 className="h-4 w-4 text-success" /> {aviso.texto}
        </p>
      )}

      {!soloLectura && (
        <>
          <div className="flex sm:justify-end">
            <button
              type="button"
              onClick={() => guardar(false)}
              disabled={pendiente || subiendo !== null || subiendoFoto !== null}
              className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded border bg-card px-5 hover:bg-accent disabled:opacity-50 sm:w-auto"
            >
              <Save className="h-4 w-4" /> {pendiente ? "Guardando..." : "Guardar borrador"}
            </button>
          </div>
          <button
            type="button"
            onClick={() => guardar(true)}
            disabled={pendiente || subiendo !== null || subiendoFoto !== null}
            title="Finalizar inspección"
            aria-label="Finalizar inspección"
            className="fixed bottom-5 right-5 z-40 inline-flex h-14 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground shadow-xl ring-4 ring-white/70 hover:opacity-90 disabled:opacity-50"
          >
            <CheckCircle2 className="h-5 w-5" /> Finalizar inspección
          </button>
        </>
      )}
    </div>
  );
}
