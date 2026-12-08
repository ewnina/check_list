import Link from "next/link";

type Miga = { texto: string; href?: string };

export function ContentHeader({
  titulo,
  subtitulo,
  migas = [],
  acciones,
}: {
  titulo: string;
  subtitulo?: string;
  migas?: Miga[];
  acciones?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold">{titulo}</h1>
        {subtitulo && <p className="text-sm text-muted-foreground">{subtitulo}</p>}
      </div>
      <div className="flex flex-col gap-2 sm:items-end">
        <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          <li>
            <Link href="/dashboard" className="text-primary hover:underline">Inicio</Link>
          </li>
          {migas.map((m) => (
            <li key={m.texto} className="flex items-center gap-1">
              <span>/</span>
              {m.href ? (
                <Link href={m.href} className="text-primary hover:underline">{m.texto}</Link>
              ) : (
                <span>{m.texto}</span>
              )}
            </li>
          ))}
        </ol>
        {acciones}
      </div>
    </div>
  );
}
