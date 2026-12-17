"use client";

import { useRef, useState } from "react";
import { Eraser, PenLine } from "lucide-react";

/**
 * Lienzo de firma táctil/ratón. Al confirmar entrega el PNG; si ya hay una firma
 * confirmada muestra su imagen con la opción de firmar de nuevo.
 */
export function SignaturePad({
  titulo,
  imagenUrl,
  onConfirmar,
  onBorrar,
  deshabilitado = false,
  guardando = false,
}: {
  titulo: string;
  imagenUrl: string | null;
  onConfirmar: (png: Blob) => void;
  onBorrar: () => void;
  deshabilitado?: boolean;
  guardando?: boolean;
}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);
  const [vacio, setVacio] = useState(true);

  function punto(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = lienzo.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  }

  function empezar(e: React.PointerEvent<HTMLCanvasElement>) {
    const ctx = lienzo.current!.getContext("2d")!;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#212529";
    lienzo.current!.setPointerCapture(e.pointerId);
    dibujando.current = true;
    const { x, y } = punto(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function mover(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dibujando.current) return;
    const ctx = lienzo.current!.getContext("2d")!;
    const { x, y } = punto(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setVacio(false);
  }

  function limpiar() {
    const c = lienzo.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setVacio(true);
  }

  function confirmar() {
    lienzo.current!.toBlob((b) => b && onConfirmar(b), "image/png");
  }

  if (imagenUrl) {
    return (
      <div className="flex flex-col gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imagenUrl} alt={`Firma: ${titulo}`} className="h-40 w-full rounded border bg-white object-contain" />
        {!deshabilitado && (
          <button
            type="button"
            onClick={onBorrar}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 self-start rounded border bg-card px-4 text-sm hover:bg-accent"
          >
            <PenLine className="h-4 w-4" /> Firmar de nuevo
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={lienzo}
        width={600}
        height={240}
        onPointerDown={empezar}
        onPointerMove={mover}
        onPointerUp={() => (dibujando.current = false)}
        onPointerCancel={() => (dibujando.current = false)}
        className="h-40 min-h-[160px] w-full touch-none rounded border-2 border-dashed bg-white"
        aria-label={`Área de firma: ${titulo}`}
      />
      <div className="flex gap-2 text-sm">
        <button
          type="button"
          onClick={limpiar}
          disabled={vacio || guardando}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded border bg-card px-4 hover:bg-accent disabled:opacity-50"
        >
          <Eraser className="h-4 w-4" /> Limpiar
        </button>
        <button
          type="button"
          onClick={confirmar}
          disabled={vacio || guardando}
          className="inline-flex min-h-11 cursor-pointer items-center rounded bg-primary px-4 text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {guardando ? "Subiendo..." : "Confirmar firma"}
        </button>
      </div>
    </div>
  );
}
