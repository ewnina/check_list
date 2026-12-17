"use client";

import { useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type OpcionCombo = { valor: string | number; texto: string };

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Lista desplegable con búsqueda al escribir y navegación por teclado. */
export function Combobox({
  etiqueta,
  opciones,
  valor,
  onCambio,
  placeholder = "Escribe para buscar...",
  deshabilitado = false,
  error,
}: {
  etiqueta: string;
  opciones: OpcionCombo[];
  valor: string | number | null;
  onCambio: (valor: string | number) => void;
  placeholder?: string;
  deshabilitado?: boolean;
  error?: string;
}) {
  const id = useId();
  const contenedor = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [activo, setActivo] = useState(0);

  const seleccionada = opciones.find((o) => o.valor === valor);
  const filtradas = useMemo(() => {
    const q = normalizar(busqueda.trim());
    return q ? opciones.filter((o) => normalizar(o.texto).includes(q)) : opciones;
  }, [opciones, busqueda]);

  function elegir(o: OpcionCombo) {
    onCambio(o.valor);
    setAbierto(false);
    setBusqueda("");
  }

  function teclado(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAbierto(true);
      setActivo((a) => Math.min(a + 1, filtradas.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActivo((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && abierto) {
      e.preventDefault();
      if (filtradas[activo]) elegir(filtradas[activo]);
    } else if (e.key === "Escape") {
      setAbierto(false);
      setBusqueda("");
    }
  }

  return (
    <div
      ref={contenedor}
      className="relative flex flex-col gap-1"
      onBlur={(e) => {
        if (!contenedor.current?.contains(e.relatedTarget as Node | null)) {
          setAbierto(false);
          setBusqueda("");
        }
      }}
    >
      <label htmlFor={id} className="text-sm font-medium">
        {etiqueta} <span className="text-danger" aria-hidden="true">*</span>
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={abierto}
          aria-controls={`${id}-lista`}
          aria-autocomplete="list"
          aria-invalid={!!error}
          autoComplete="off"
          disabled={deshabilitado}
          placeholder={placeholder}
          value={abierto ? busqueda : (seleccionada?.texto ?? "")}
          onFocus={() => {
            setAbierto(true);
            setBusqueda("");
            setActivo(0);
          }}
          onChange={(e) => {
            setBusqueda(e.target.value);
            setAbierto(true);
            setActivo(0);
          }}
          onKeyDown={teclado}
          className={cn(
            "h-11 w-full rounded border bg-card px-3 pr-9 disabled:cursor-not-allowed disabled:bg-muted",
            error && "border-danger",
          )}
        />
        <ChevronDown className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-muted-foreground" />
      </div>
      {abierto && (
        <ul
          id={`${id}-lista`}
          role="listbox"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded border bg-card py-1 shadow-card"
        >
          {filtradas.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">Sin resultados</li>}
          {filtradas.map((o, i) => (
            <li
              key={o.valor}
              role="option"
              aria-selected={o.valor === valor}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => elegir(o)}
              onMouseEnter={() => setActivo(i)}
              className={cn(
                "cursor-pointer px-3 py-2 text-sm",
                i === activo && "bg-accent",
                o.valor === valor && "font-semibold",
              )}
            >
              {o.texto}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
