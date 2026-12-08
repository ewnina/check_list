"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registrarFirma } from "../acciones";

export function Firma({ servicioId }: { servicioId: number }) {
  const router = useRouter();
  const lienzo = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);
  const [vacio, setVacio] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  async function guardar() {
    setGuardando(true);
    setError(null);
    try {
      const blob: Blob = await new Promise((ok, fallo) =>
        lienzo.current!.toBlob((b) => (b ? ok(b) : fallo(new Error("firma"))), "image/png"),
      );
      const ruta = `servicio_${servicioId}/firma_${Date.now()}.png`;
      const { error } = await createClient()
        .storage.from("evidencias")
        .upload(ruta, blob, { contentType: "image/png" });
      if (error) throw error;
      await registrarFirma(servicioId, ruta);
      router.refresh();
    } catch (err) {
      console.error("[firma]", err);
      setError("No se pudo guardar la firma. Inténtalo de nuevo.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={lienzo}
        width={600}
        height={200}
        onPointerDown={empezar}
        onPointerMove={mover}
        onPointerUp={() => (dibujando.current = false)}
        onPointerCancel={() => (dibujando.current = false)}
        className="w-full touch-none rounded border bg-white"
        aria-label="Área de firma"
      />
      <div className="flex gap-2 text-sm">
        <button type="button" onClick={limpiar} className="rounded border bg-card px-3 py-2 hover:bg-accent">
          Limpiar
        </button>
        <button
          type="button"
          onClick={guardar}
          disabled={vacio || guardando}
          className="rounded bg-primary px-3 py-2 text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {guardando ? "Guardando..." : "Guardar firma"}
        </button>
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
