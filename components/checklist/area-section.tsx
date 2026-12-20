"use client";

import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AreaForm, AreaSede, ErrorInspeccion, ItemForm } from "@/lib/checklist";
import { ItemRow } from "./item-row";

export function AreaSection({
  id,
  area,
  indice,
  abierta,
  onAlternar,
  onCambioItem,
  onNoAplica,
  opcionesArea,
  onArea,
  soloLectura,
  errores,
  fotoUrls,
  subiendoFoto,
  errorFoto,
  onAgregarFotos,
  onQuitarFoto,
}: {
  id: string;
  area: AreaForm;
  indice: number;
  abierta: boolean;
  onAlternar: () => void;
  onCambioItem: (item: number, cambio: Partial<ItemForm>) => void;
  onNoAplica: (valor: boolean) => void;
  /** Áreas de la sede de este tipo de sección. */
  opcionesArea: AreaSede[];
  onArea: (areaId: number | null) => void;
  soloLectura: boolean;
  errores: ErrorInspeccion[];
  fotoUrls: Record<string, string>;
  subiendoFoto: string | null;
  errorFoto: { clave: string; texto: string } | null;
  onAgregarFotos: (item: number, archivos: File[]) => void;
  onQuitarFoto: (item: number, ruta: string) => void;
}) {
  const oks = area.items.filter((i) => i.resultado === "ok").length;
  const nos = area.items.filter((i) => i.resultado === "no").length;
  const tieneError = !area.no_aplica && errores.some((e) => e.area === indice);
  const areaElegida = opcionesArea.find((a) => a.id === area.area_id);

  return (
    <section
      id={id}
      className={cn(
        "scroll-mt-40 rounded bg-card shadow-card",
        area.no_aplica && "bg-muted/60",
        tieneError && "ring-2 ring-danger",
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={onAlternar}
          aria-expanded={abierta}
          aria-controls={`${id}-cuerpo`}
          className="flex min-h-11 flex-1 cursor-pointer items-center gap-2 text-left"
        >
          <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", !abierta && "-rotate-90")} />
          <h2 className="text-base font-semibold">{area.area_nombre}</h2>
          {area.no_aplica ? (
            <span className="rounded bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">No aplica</span>
          ) : (
            <span className="flex gap-1 text-xs">
              <span className="rounded bg-success/15 px-2 py-0.5 font-medium text-success">{oks} Ok</span>
              <span className="rounded bg-danger/15 px-2 py-0.5 font-medium text-danger">{nos} No</span>
            </span>
          )}
        </button>

        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <span>No aplica</span>
          <button
            type="button"
            role="switch"
            aria-checked={area.no_aplica}
            aria-label={`No aplica: ${area.area_nombre}`}
            disabled={soloLectura}
            onClick={() => onNoAplica(!area.no_aplica)}
            className={cn(
              "relative h-7 w-12 cursor-pointer rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60",
              area.no_aplica ? "bg-secondary" : "bg-border",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all",
                area.no_aplica ? "left-[22px]" : "left-0.5",
              )}
            />
          </button>
        </label>
      </header>

      {abierta && (
        <div id={`${id}-cuerpo`} className="border-t px-4">
          {!area.no_aplica && (opcionesArea.length > 0 || areaElegida) && (
            <label className="flex flex-col gap-1 py-3 text-sm font-medium">
              Área de la sede
              {soloLectura ? (
                <span className="font-normal">{areaElegida?.nombre ?? "—"}</span>
              ) : (
                <select
                  value={area.area_id ?? ""}
                  onChange={(e) => onArea(e.target.value ? Number(e.target.value) : null)}
                  className="h-11 w-full rounded border bg-card px-3 font-normal sm:max-w-sm"
                >
                  <option value="">Sin área específica</option>
                  {opcionesArea.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
                </select>
              )}
            </label>
          )}
          <ul>
            {area.items.map((item, j) => (
              <ItemRow
                key={item.item_id ?? `${item.item}-${j}`}
                item={item}
                deshabilitado={soloLectura || area.no_aplica}
                onCambio={(c) => onCambioItem(j, c)}
                fotoUrls={fotoUrls}
                subiendoFoto={subiendoFoto === `${indice}-${j}`}
                errorFoto={errorFoto?.clave === `${indice}-${j}` ? errorFoto.texto : null}
                onAgregarFotos={(f) => onAgregarFotos(j, f)}
                onQuitarFoto={(r) => onQuitarFoto(j, r)}
                error={errores.find((e) => e.area === indice && e.campo === `item-${j}`)?.mensaje}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
