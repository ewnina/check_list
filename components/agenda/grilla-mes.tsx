"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import { DIAS_CORTOS, TIPOS } from "@/lib/agenda/constantes";
import { diaSemana, partes, sumarDias } from "@/lib/agenda/fechas";
import type { EventoAgenda } from "@/lib/agenda/tipos";
import { moverEventoAgenda } from "@/app/(app)/agenda/acciones";
import { ChipActividad } from "./chip-actividad";

const MAX_CHIPS = 4;

type Props = {
  mes: number;
  inicio: string;
  semanas: number;
  hoy: string;
  seleccionado: string;
  eventosPorDia: Record<string, EventoAgenda[]>;
  /** Enlace de cada día de la cuadrícula (las funciones no pueden cruzar al navegador). */
  hrefs: Record<string, string>;
  /** Admin y supervisor pueden arrastrar los eventos programados a otro día. */
  puedeMover: boolean;
};

const dma = (iso: string) => iso.split("-").reverse().join("-");

/**
 * Cuadrícula de lunes a domingo. Cada día es un enlace que selecciona el día; quien puede editar la agenda
 * arrastra un evento programado a otro día para cambiarle la fecha (el horario y el equipo se conservan).
 */
export function GrillaMes({ mes, inicio, semanas, hoy, seleccionado, eventosPorDia, hrefs, puedeMover }: Props) {
  const celdas = Array.from({ length: semanas * 7 }, (_, i) => sumarDias(inicio, i));
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [arrastrando, setArrastrando] = useState<EventoAgenda | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  function soltar(fecha: string) {
    const evento = arrastrando;
    setArrastrando(null);
    setSobre(null);
    if (!evento || evento.fecha === fecha) return;
    setAviso(null);
    iniciar(async () => {
      const r = await moverEventoAgenda(evento.origen, evento.id, fecha);
      if (!r.ok) return setAviso({ tipo: "error", texto: r.mensaje });
      setAviso({ tipo: "ok", texto: `Movido al ${dma(fecha)}.${r.avisos.length ? ` ${r.avisos.join(" ")}` : ""}` });
      router.refresh();
    });
  }

  return (
    <div className={cn("overflow-hidden rounded border bg-card shadow-card", pendiente && "opacity-70")}>
      <div aria-live="polite">
        {aviso && (
          <p
            role={aviso.tipo === "error" ? "alert" : "status"}
            className={cn("border-b p-2 text-sm", aviso.tipo === "error" ? "bg-danger/10 text-danger" : "bg-success/10")}
          >
            {aviso.texto}
          </p>
        )}
      </div>
      <div className="grid grid-cols-7 bg-muted text-center text-xs font-semibold">
        {DIAS_CORTOS.map((d) => (
          <div key={d} className="px-1 py-2">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {celdas.map((fecha) => {
          const [, m, d] = partes(fecha);
          const dentro = m === mes;
          const domingo = diaSemana(fecha) === 0;
          const eventos = eventosPorDia[fecha] ?? [];
          const resto = eventos.length - MAX_CHIPS;

          return (
            <Link
              key={fecha}
              href={hrefs[fecha]}
              scroll={false}
              draggable={false}
              onDragOver={(ev) => {
                if (arrastrando && arrastrando.fecha !== fecha) {
                  ev.preventDefault();
                  setSobre(fecha);
                }
              }}
              onDragLeave={() => setSobre((s) => (s === fecha ? null : s))}
              onDrop={(ev) => {
                ev.preventDefault();
                soltar(fecha);
              }}
              aria-label={`${d}/${m}${eventos.length ? `, ${eventos.length} evento${eventos.length === 1 ? "" : "s"}` : ""}${domingo ? ", cerrado" : ""}`}
              aria-current={fecha === hoy ? "date" : undefined}
              className={cn(
                "flex min-h-14 cursor-pointer flex-col gap-1 border-r border-t p-1 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary sm:min-h-28 sm:p-1.5",
                !dentro && "text-muted-foreground opacity-60",
                domingo && "bg-muted/50",
                fecha === seleccionado && "bg-accent ring-2 ring-inset ring-primary",
                sobre === fecha && "bg-primary/10 ring-2 ring-inset ring-primary",
              )}
            >
              <span className="flex items-center justify-between">
                <span
                  className={cn(
                    "flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold",
                    fecha === hoy && "bg-primary text-primary-foreground",
                  )}
                >
                  {d}
                </span>
                {domingo && dentro && <span className="hidden text-[10px] text-muted-foreground sm:inline">Cerrado</span>}
              </span>

              <span className="hidden flex-col gap-0.5 sm:flex">
                {eventos.slice(0, MAX_CHIPS).map((e) =>
                  puedeMover && e.estado === "programada" ? (
                    <span
                      key={e.clave}
                      draggable
                      onDragStart={(ev) => {
                        ev.stopPropagation();
                        ev.dataTransfer.effectAllowed = "move";
                        ev.dataTransfer.setData("text/plain", e.clave);
                        setArrastrando(e);
                      }}
                      onDragEnd={() => {
                        setArrastrando(null);
                        setSobre(null);
                      }}
                      title="Arrastra a otro día para moverlo"
                      className="block cursor-grab active:cursor-grabbing"
                    >
                      <ChipActividad evento={e} />
                    </span>
                  ) : (
                    <ChipActividad key={e.clave} evento={e} />
                  ),
                )}
                {resto > 0 && <span className="px-1 text-[11px] text-muted-foreground">+{resto} más</span>}
              </span>

              <span className="flex flex-wrap gap-0.5 sm:hidden" aria-hidden>
                {eventos.slice(0, MAX_CHIPS).map((e) => (
                  <span
                    key={e.clave}
                    className={cn("h-1.5 w-1.5 rounded-full", TIPOS[e.tipo].punto, e.estado === "cancelada" && "opacity-40")}
                  />
                ))}
                {resto > 0 && <span className="text-[9px] leading-none text-muted-foreground">+{resto}</span>}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
