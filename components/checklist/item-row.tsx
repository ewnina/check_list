"use client";

import { useId, useRef } from "react";
import { Camera, ImagePlus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { MAX_FOTOS_ITEM, type ItemForm, type Resultado } from "@/lib/checklist";

export function ItemRow({
  item,
  onCambio,
  deshabilitado,
  error,
  fotoUrls,
  subiendoFoto,
  errorFoto,
  onAgregarFotos,
  onQuitarFoto,
}: {
  item: ItemForm;
  onCambio: (cambio: Partial<ItemForm>) => void;
  deshabilitado: boolean;
  error?: string;
  fotoUrls: Record<string, string>;
  subiendoFoto: boolean;
  errorFoto: string | null;
  onAgregarFotos: (archivos: File[]) => void;
  onQuitarFoto: (ruta: string) => void;
}) {
  const id = useId();
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const requiereObs = item.resultado === "no";
  const lleno = item.fotos.length >= MAX_FOTOS_ITEM;

  function elegidas(e: React.ChangeEvent<HTMLInputElement>) {
    const archivos = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (archivos.length) onAgregarFotos(archivos);
  }

  function opcion(valor: Resultado, texto: string, activa: string) {
    const marcado = item.resultado === valor;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={marcado}
        disabled={deshabilitado}
        onClick={() => onCambio({ resultado: valor })}
        className={cn(
          "min-h-11 min-w-16 cursor-pointer rounded border px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed",
          marcado ? activa : "bg-card hover:bg-accent",
          deshabilitado && !marcado && "opacity-50",
        )}
      >
        {texto}
      </button>
    );
  }

  return (
    <li className={cn("flex flex-col gap-2 border-b py-3 last:border-0", deshabilitado && "opacity-60")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={id} className="text-sm font-medium">{item.item}</span>
        <div role="radiogroup" aria-labelledby={id} className="flex gap-2">
          {opcion("ok", "Ok", "border-success bg-success text-success-foreground")}
          {opcion("no", "No", "border-danger bg-danger text-destructive-foreground")}
        </div>
      </div>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        <span>
          Observaciones {requiereObs && <span className="font-semibold text-danger">(obligatoria)</span>}
        </span>
        <textarea
          value={item.observaciones}
          onChange={(e) => onCambio({ observaciones: e.target.value })}
          disabled={deshabilitado}
          rows={2}
          maxLength={1000}
          aria-invalid={!!error}
          className={cn(
            "w-full rounded border bg-card px-3 py-2 text-sm text-foreground disabled:cursor-not-allowed disabled:bg-muted",
            error && "border-danger",
          )}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        <span>
          Recomendaciones {requiereObs && <span className="font-semibold text-danger">(obligatoria)</span>}
        </span>
        <textarea
          value={item.recomendaciones}
          onChange={(e) => onCambio({ recomendaciones: e.target.value })}
          disabled={deshabilitado}
          rows={2}
          maxLength={1000}
          aria-invalid={!!error}
          className={cn(
            "w-full rounded border bg-card px-3 py-2 text-sm text-foreground disabled:cursor-not-allowed disabled:bg-muted",
            error && "border-danger",
          )}
        />
      </label>
      {error && <p className="text-xs text-danger">{error}</p>}

      {errorFoto && <p role="alert" className="text-xs text-danger">{errorFoto}</p>}

      {(item.fotos.length > 0 || !deshabilitado) && (
        <div className="flex flex-wrap items-center gap-2">
          {item.fotos.map((ruta, n) => {
            const url = fotoUrls[ruta];
            return (
              <div key={ruta} className="relative">
                {url ? (
                  <a href={url} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`Foto ${n + 1} de ${item.item}`} className="h-20 w-20 rounded border object-cover" />
                  </a>
                ) : (
                  <div className="h-20 w-20 rounded border bg-muted" />
                )}
                {!deshabilitado && (
                  <button
                    type="button"
                    onClick={() => onQuitarFoto(ruta)}
                    aria-label={`Quitar foto ${n + 1} de ${item.item}`}
                    className="absolute -right-2 -top-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-danger text-destructive-foreground shadow"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
          {!deshabilitado && (
            <>
              <input ref={camara} type="file" accept="image/*" capture="environment" className="hidden" onChange={elegidas} />
              <input ref={galeria} type="file" accept="image/*" multiple className="hidden" onChange={elegidas} />
              <button
                type="button"
                onClick={() => camara.current?.click()}
                disabled={lleno || subiendoFoto}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded border bg-card px-3 text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Camera className="h-4 w-4" /> {subiendoFoto ? "Subiendo..." : "Tomar foto"}
              </button>
              <button
                type="button"
                onClick={() => galeria.current?.click()}
                disabled={lleno || subiendoFoto}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded border bg-card px-3 text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ImagePlus className="h-4 w-4" /> Galería
              </button>
              <span className="text-xs text-muted-foreground">
                {item.fotos.length}/{MAX_FOTOS_ITEM}
              </span>
            </>
          )}
        </div>
      )}
    </li>
  );
}
