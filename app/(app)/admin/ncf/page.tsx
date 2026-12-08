import Link from "next/link";
import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { EstadoFacturaBadge, fechaCorta } from "@/lib/fumi";
import { TIPOS_NCF, etiquetaNcf } from "@/lib/ncf";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { cambiarEstadoSecuencia, crearSecuencia } from "./acciones";

const campo = "border rounded px-3 py-2 bg-card w-full";

function estadoSecuencia(s: any, hoy: string) {
  if (!s.activa) return { texto: "Inactiva", color: "bg-muted text-foreground" };
  if (s.vence < hoy) return { texto: "Vencida", color: "bg-danger text-danger-foreground" };
  if (s.siguiente > s.hasta) return { texto: "Agotada", color: "bg-danger text-danger-foreground" };
  return { texto: "Vigente", color: "bg-success text-success-foreground" };
}

async function Contenido({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase } = await requireRol("admin");

  const [{ data: secuencias }, { data: emitidos }] = await Promise.all([
    supabase.from("ncf_secuencias").select("*").order("tipo").order("desde"),
    supabase
      .from("facturas")
      .select("id, numero, ncf, fecha, estado, total, solicitudes(clientes(nombre))")
      .not("ncf", "is", null)
      .order("ncf", { ascending: false })
      .limit(30),
  ]);

  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
  const en30 = new Date(Date.now() + 30 * 86_400_000).toLocaleDateString("en-CA", {
    timeZone: "America/Santo_Domingo",
  });

  const alertas: string[] = [];
  for (const s of (secuencias ?? []) as any[]) {
    if (!s.activa || s.vence < hoy || s.siguiente > s.hasta) continue;
    const quedan = s.hasta - s.siguiente + 1;
    const total = s.hasta - s.desde + 1;
    if (quedan <= Math.max(10, total * 0.1)) alertas.push(`La secuencia ${s.tipo} (${s.desde}-${s.hasta}) tiene solo ${quedan} números disponibles.`);
    if (s.vence <= en30) alertas.push(`La secuencia ${s.tipo} (${s.desde}-${s.hasta}) vence el ${fechaCorta(s.vence)}.`);
  }

  return (
    <>
      <ContentHeader
        titulo="Control de NCF"
        subtitulo="Secuencias de comprobantes fiscales autorizadas por la DGII. Se asignan al emitir una factura cuando el cliente exige NCF."
        migas={[{ texto: "Administración" }, { texto: "Control de NCF" }]}
      />

      <AvisoError mensaje={error} />

      {alertas.length > 0 && (
        <ul className="flex flex-col gap-1 rounded border border-warning bg-warning/10 p-3 text-sm">
          {alertas.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}

      <Card titulo="Registrar secuencia autorizada">
        <form action={crearSecuencia} className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_auto] lg:items-end">
          <label className="flex flex-col gap-1">
            Tipo de comprobante
            <select name="tipo" className={campo} defaultValue="B01">
              {Object.keys(TIPOS_NCF).map((t) => (
                <option key={t} value={t}>{etiquetaNcf(t)}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Desde (N.º)
            <input name="desde" type="number" min="1" max="99999999" required placeholder="1" className={campo} />
          </label>
          <label className="flex flex-col gap-1">
            Hasta (N.º)
            <input name="hasta" type="number" min="1" max="99999999" required placeholder="100" className={campo} />
          </label>
          <label className="flex flex-col gap-1">
            Vence
            <input name="vence" type="date" required className={campo} />
          </label>
          <button className="rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">Registrar</button>
        </form>
      </Card>

      <Card titulo="Secuencias">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="py-2 pr-3">Tipo</th>
                <th className="pr-3">Rango</th>
                <th className="pr-3">Próximo NCF</th>
                <th className="pr-3">Disponibles</th>
                <th className="pr-3">Vence</th>
                <th className="pr-3">Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {secuencias?.map((s: any) => {
                const e = estadoSecuencia(s, hoy);
                const quedan = Math.max(0, s.hasta - s.siguiente + 1);
                return (
                  <tr key={s.id} className="border-b last:border-0">
                    <td className="py-2 pr-3">{etiquetaNcf(s.tipo)}</td>
                    <td className="pr-3 whitespace-nowrap">{s.desde} – {s.hasta}</td>
                    <td className="pr-3 whitespace-nowrap font-mono">
                      {s.siguiente <= s.hasta ? `${s.tipo}${String(s.siguiente).padStart(8, "0")}` : "—"}
                    </td>
                    <td className="pr-3">{quedan}</td>
                    <td className="pr-3 whitespace-nowrap">{fechaCorta(s.vence)}</td>
                    <td className="pr-3">
                      <span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${e.color}`}>{e.texto}</span>
                    </td>
                    <td>
                      <form action={cambiarEstadoSecuencia}>
                        <input type="hidden" name="secuencia_id" value={s.id} />
                        <input type="hidden" name="activa" value={s.activa ? "0" : "1"} />
                        <button className="text-primary hover:underline">{s.activa ? "Desactivar" : "Activar"}</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
              {!secuencias?.length && (
                <tr>
                  <td colSpan={7} className="py-3 text-muted-foreground">
                    Aún no hay secuencias. Registra la que te autorizó la DGII.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card titulo="Comprobantes emitidos (últimos 30)">
        <div className="divide-y text-sm">
          {emitidos?.map((f: any) => (
            <Link key={f.id} href={`/facturas/${f.id}`} className="flex items-center justify-between gap-3 py-2 hover:bg-accent">
              <span className="flex flex-col">
                <span className="font-mono font-medium">{f.ncf}</span>
                <span className="text-xs text-muted-foreground">
                  {f.numero} · {f.solicitudes?.clientes?.nombre} · {fechaCorta(f.fecha)}
                </span>
              </span>
              <span className="flex items-center gap-2">
                {f.estado === "anulada" && (
                  <span className="text-xs text-danger">NCF anulado: repórtalo a la DGII (607/608)</span>
                )}
                <EstadoFacturaBadge estado={f.estado} />
              </span>
            </Link>
          ))}
          {!emitidos?.length && <p className="py-2 text-muted-foreground">Aún no se ha emitido ningún comprobante.</p>}
        </div>
      </Card>
    </>
  );
}

export default function NcfPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
