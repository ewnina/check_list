"use client";

import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type OpcionCombo = { valor: string | number; texto: string };

const LIBRE = "__texto_libre__";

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
  requerido = true,
  onTextoLibre,
}: {
  etiqueta: string;
  opciones: OpcionCombo[];
  valor: string | number | null;
  onCambio: (valor: string | number) => void;
  placeholder?: string;
  deshabilitado?: boolean;
  error?: string;
  requerido?: boolean;
  /** Si se indica, se ofrece «Agregar "texto"» para escribir un valor que no está en la lista. */
  onTextoLibre?: (texto: string) => void;
}) {
  const id = useId();
  const contenedor = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [activo, setActivo] = useState(0);
  const entrada = useRef<HTMLInputElement>(null);
  const [sinCompletar, setSinCompletar] = useState(false);

  const seleccionada = opciones.find((o) => o.valor === valor);
  const filtradas = useMemo(() => {
    const q = normalizar(busqueda.trim());
    const coincidentes = q ? opciones.filter((o) => normalizar(o.texto).includes(q)) : opciones;
    const hayExacta = coincidentes.some((o) => normalizar(o.texto) === q);
    return onTextoLibre && q && !hayExacta ? [...coincidentes, { valor: LIBRE, texto: `Agregar «${busqueda.trim()}»` }] : coincidentes;
  }, [opciones, busqueda, onTextoLibre]);

  // Autocompletado en línea: la primera opción que empieza con lo escrito completa el texto (resaltado).
  const sugerida = useMemo(() => {
    if (!abierto || !busqueda || sinCompletar) return null;
    const q = normalizar(busqueda);
    return filtradas.find((o) => o.valor !== LIBRE && normalizar(o.texto.slice(0, busqueda.length)) === q) ?? null;
  }, [abierto, busqueda, filtradas, sinCompletar]);
  const completado = sugerida ? busqueda + sugerida.texto.slice(busqueda.length) : busqueda;

  useLayoutEffect(() => {
    if (sugerida && entrada.current && document.activeElement === entrada.current) {
      entrada.current.setSelectionRange(busqueda.length, completado.length);
    }
  }, [sugerida, busqueda, completado]);

  function elegir(o: OpcionCombo) {
    if (o.valor === LIBRE) onTextoLibre?.(busqueda.trim());
    else onCambio(o.valor);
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
      const o = sugerida ?? filtradas[activo];
      if (o) elegir(o);
    } else if (e.key === "Tab" && abierto && sugerida) {
      elegir(sugerida);
    } else if (e.key === "Backspace" || e.key === "Delete") {
      setSinCompletar(true);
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
        {etiqueta} {requerido && <span className="text-danger" aria-hidden="true">*</span>}
      </label>
      <div className="relative">
        <input
          id={id}
          ref={entrada}
          type="text"
          role="combobox"
          aria-expanded={abierto}
          aria-controls={`${id}-lista`}
          aria-autocomplete="list"
          aria-invalid={!!error}
          autoComplete="off"
          disabled={deshabilitado}
          placeholder={placeholder}
          value={abierto ? completado : (seleccionada?.texto ?? "")}
          onFocus={() => {
            setAbierto(true);
            setBusqueda("");
            setActivo(0);
          }}
          onChange={(e) => {
            const escrito = e.target.value.slice(0, e.target.selectionStart ?? e.target.value.length);
            setSinCompletar(/^delete/.test((e.nativeEvent as InputEvent).inputType ?? ""));
            setBusqueda(escrito);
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
                (sugerida ? o.valor === sugerida.valor : i === activo) && "bg-accent",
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
