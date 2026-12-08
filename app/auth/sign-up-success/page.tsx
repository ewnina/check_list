import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function Page() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">¡Gracias por registrarte!</CardTitle>
        <CardDescription>Revisa tu correo para confirmar la cuenta</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          Te registraste correctamente. Confirma tu cuenta desde el correo que te enviamos antes de iniciar sesión.
        </p>
      </CardContent>
    </Card>
  );
}
