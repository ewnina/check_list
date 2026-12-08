import { Construction } from "lucide-react";
import { Card } from "./card";
import { ContentHeader } from "./content-header";

export function Proximamente({ titulo, descripcion }: { titulo: string; descripcion: string }) {
  return (
    <>
      <ContentHeader titulo={titulo} migas={[{ texto: titulo }]} />
      <Card>
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <Construction className="h-10 w-10 text-warning" />
          <p className="font-medium">Próximamente</p>
          <p className="max-w-md text-sm text-muted-foreground">{descripcion}</p>
        </div>
      </Card>
    </>
  );
}
