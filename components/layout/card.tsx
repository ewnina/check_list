import { cn } from "@/lib/utils";

export function Card({
  titulo,
  acciones,
  pie,
  className,
  children,
}: {
  titulo?: string;
  acciones?: React.ReactNode;
  pie?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("rounded bg-card shadow-card", className)}>
      {(titulo || acciones) && (
        <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <h2 className="text-base font-semibold">{titulo}</h2>
          {acciones}
        </header>
      )}
      <div className="p-4">{children}</div>
      {pie && <footer className="border-t px-4 py-3">{pie}</footer>}
    </section>
  );
}
